package com.medicycle.service;

import com.medicycle.dto.request.DonationRequest;
import com.medicycle.dto.response.DonationResponse;
import com.medicycle.dto.response.NearestLocationResponse;
import com.medicycle.dto.response.PagedResponse;
import com.medicycle.entity.Medicine;
import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.MedicineImage;
import com.medicycle.entity.User;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.MedicineDonationRepository;
import com.medicycle.repository.MedicineImageRepository;
import com.medicycle.repository.MedicineRepository;
import com.medicycle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DonationService {

    private final MedicineDonationRepository donationRepository;
    private final MedicineRepository medicineRepository;
    private final UserRepository userRepository;
    private final MedicineImageRepository imageRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final MedicineAvailabilityService availabilityService;

    @Transactional
    public DonationResponse createDonation(DonationRequest request, Long donorId) {
        User donor = userRepository.findById(donorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + donorId));

        Medicine medicine;
        if (request.getMedicineId() != null) {
            medicine = medicineRepository.findById(request.getMedicineId())
                    .orElseThrow(() -> new ResourceNotFoundException("Medicine not found: " + request.getMedicineId()));
        } else if (request.getMedicineName() != null && !request.getMedicineName().isBlank()) {
            medicine = medicineRepository.findByMedicineNameContainingIgnoreCase(request.getMedicineName().trim())
                    .stream()
                    .filter(m -> equalIgnoreCase(m.getManufacturer(), request.getManufacturer()))
                    .filter(m -> equalIgnoreCase(m.getCategory(), request.getCategory()))
                    .filter(m -> equalIgnoreCase(m.getDosage(), request.getDosage()))
                    .findFirst()
                    .orElseGet(() -> {
                        Medicine newMed = Medicine.builder()
                                .medicineName(request.getMedicineName().trim())
                                .manufacturer(request.getManufacturer())
                                .category(request.getCategory())
                                .dosage(request.getDosage())
                                .description(request.getDescription())
                                .requiresPrescription(request.isRequiresPrescription())
                                .build();
                        return medicineRepository.save(newMed);
                    });
        } else {
            throw new IllegalArgumentException("Medicine ID or Medicine Name is required");
        }

        MedicineDonation donation = MedicineDonation.builder()
                .donor(donor)
                .medicine(medicine)
                .quantity(request.getQuantity())
                .batchNumber(request.getBatchNumber())
                .manufactureDate(request.getManufactureDate())
                .expiryDate(request.getExpiryDate())
                .condition(request.getCondition())
                .status(DonationStatus.PENDING)
                .remarks(request.getRemarks())
                .city(donor.getCity())
                .state(donor.getState())
                .pincode(donor.getPincode())
                .latitude(donor.getLatitude())
                .longitude(donor.getLongitude())
                .build();

        donation = donationRepository.save(donation);

        List<String> imageUrls = new ArrayList<>();
        if (request.getImageUrls() != null) {
            for (String url : request.getImageUrls()) {
                MedicineImage image = MedicineImage.builder()
                        .donation(donation)
                        .imageUrl(url)
                        .imageType("DONATION")
                        .build();
                imageRepository.save(image);
                imageUrls.add(url);
            }
        }

        notificationService.createNotification(
                donor,
                "Donation Submitted",
                "Your donation of " + medicine.getMedicineName() + " has been submitted and is pending review.",
                "DONATION");

        notifyPharmacies(donation, medicine);

        auditService.log(donor, "DONATION_CREATED", "MedicineDonation", donation.getId());

        return DtoMapper.toDonationResponse(donation, imageUrls);
    }

    private void notifyPharmacies(MedicineDonation donation, Medicine medicine) {
        List<User> pharmacyUsers = new ArrayList<>(userRepository.findByRole_RoleName(RoleType.PHARMACY));
        pharmacyUsers.addAll(userRepository.findByRole_RoleName(RoleType.ADMIN));
        pharmacyUsers.forEach(pharmacy -> notificationService.createNotification(
                pharmacy,
                "New Donation Pending",
                "A new donation of " + medicine.getMedicineName() + " (qty: " + donation.getQuantity() + ") requires verification.",
                "VERIFICATION"));
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> getAllDonations() {
        return donationRepository.findAll().stream()
                .map(d -> DtoMapper.toDonationResponse(d, getImageUrls(d.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> getDonationsByDonor(Long donorId) {
        return donationRepository.findByDonorId(donorId).stream()
                .map(d -> DtoMapper.toDonationResponse(d, getImageUrls(d.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public PagedResponse<DonationResponse> getDonationsPage(Long donorId, Pageable pageable) {
        Page<MedicineDonation> page = donorId == null
                ? donationRepository.findAllPage(pageable)
                : donationRepository.findByDonorIdPage(donorId, pageable);
        return PagedResponse.<DonationResponse>builder()
                .content(page.getContent().stream().map(d -> DtoMapper.toDonationResponse(d, getImageUrls(d.getId()))).toList())
                .page(page.getNumber()).size(page.getSize()).totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages()).last(page.isLast()).build();
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> getAvailableDonations(String city, String state) {
        List<DonationResponse> entries = availabilityService.getAvailableLots(null).stream()
                .map(this::poolEntry)
                .filter(d -> city == null || city.isBlank() || city.equalsIgnoreCase(d.getCity()))
                .filter(d -> state == null || state.isBlank() || state.equalsIgnoreCase(d.getState()))
                .toList();
        if (entries.isEmpty()) return entries;

        var ids = entries.stream().map(DonationResponse::getId).toList();
        var images = imageRepository.findByDonationIdIn(ids).stream()
                .collect(Collectors.groupingBy(image -> image.getDonation().getId(),
                        Collectors.mapping(MedicineImage::getImageUrl, Collectors.toList())));
        entries.forEach(entry -> entry.setImageUrls(images.getOrDefault(entry.getId(), List.of())));
        return entries;
    }

    private DonationResponse poolEntry(MedicineAvailabilityService.AvailableLot lot) {
        MedicineDonation donation = lot.donation();
        Medicine medicine = donation.getMedicine();
        User pharmacy = lot.pharmacy();
        // Pool entries describe the medicine and its pickup location. Donor contact and QR
        // details belong only on the donation management screens.
        return DonationResponse.builder()
                .id(donation.getId())
                .medicineId(medicine.getId())
                .medicineName(medicine.getMedicineName())
                .medicineCategory(medicine.getCategory())
                .medicineDosage(medicine.getDosage())
                .quantity(lot.quantity())
                .expiryDate(donation.getExpiryDate())
                .condition(donation.getCondition())
                .status(donation.getStatus())
                .createdAt(donation.getCreatedAt())
                .city(pharmacy != null ? pharmacy.getCity() : donation.getCity())
                .state(pharmacy != null ? pharmacy.getState() : donation.getState())
                .pincode(pharmacy != null ? pharmacy.getPincode() : null)
                .latitude(pharmacy != null ? pharmacy.getLatitude() : null)
                .longitude(pharmacy != null ? pharmacy.getLongitude() : null)
                .build();
    }

    @Transactional(readOnly = true)
    public DonationResponse getDonationById(Long id) {
        MedicineDonation donation = donationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Donation not found: " + id));
        return DtoMapper.toDonationResponse(donation, getImageUrls(id));
    }

    @Transactional(readOnly = true)
    public NearestLocationResponse findNearestLocations(Long medicineId, Double latitude, Double longitude, String city, String state) {
        Medicine medicine = medicineRepository.findById(medicineId)
                .orElseThrow(() -> new ResourceNotFoundException("Medicine not found: " + medicineId));

        List<DonationResponse> available = availabilityService.getAvailableLots(medicineId).stream()
                .map(this::poolEntry)
                .toList();
        boolean availableInCity = city != null && !city.isBlank()
                && available.stream().anyMatch(d -> city.equalsIgnoreCase(d.getCity()));

        Map<String, NearestLocationResponse.LocationAvailability> locationMap = new LinkedHashMap<>();
        for (DonationResponse d : available) {
            if (d.getLatitude() == null || d.getLongitude() == null) continue;
            String locCity = d.getCity();
            if (locCity == null || locCity.isBlank()) continue;

            double distance = 0;
            if (latitude != null && longitude != null) {
                distance = haversineDistance(latitude, longitude, d.getLatitude(), d.getLongitude());
            }

            String directionsUrl;
            if (latitude != null && longitude != null) {
                directionsUrl = buildDirectionsUrl(
                        latitude + "," + longitude,
                        d.getLatitude() + "," + d.getLongitude());
            } else {
                directionsUrl = buildDirectionsUrl(
                        (city != null ? city + " " + state : ""),
                        d.getCity() + " " + d.getState() + " " + d.getPincode());
            }

            String key = locCity.toLowerCase() + "|" + (d.getState() != null ? d.getState().toLowerCase() : "");
            locationMap.merge(key, NearestLocationResponse.LocationAvailability.builder()
                    .city(d.getCity())
                    .state(d.getState())
                    .pincode(d.getPincode())
                    .latitude(d.getLatitude())
                    .longitude(d.getLongitude())
                    .distanceKm(Math.round(distance * 10.0) / 10.0)
                    .availableQuantity(d.getQuantity())
                    .donationCount(1)
                    .matchScore(calculateMatchScore(distance, d.getExpiryDate(), d.getQuantity()))
                    .directionsUrl(directionsUrl)
                    .build(),
                    (existing, incoming) -> {
                        existing.setAvailableQuantity(existing.getAvailableQuantity() + incoming.getAvailableQuantity());
                        existing.setDonationCount(existing.getDonationCount() + 1);
                        existing.setMatchScore(Math.max(existing.getMatchScore(), incoming.getMatchScore()));
                        return existing;
                    });
        }

        List<NearestLocationResponse.LocationAvailability> sorted = new ArrayList<>(locationMap.values());
        sorted.sort((a, b) -> Double.compare(b.getMatchScore(), a.getMatchScore()));

        return NearestLocationResponse.builder()
                .medicineId(medicineId)
                .medicineName(medicine.getMedicineName())
                .requestedCity(city)
                .availableInCity(availableInCity)
                .nearestLocations(sorted)
                .build();
    }

    private double calculateMatchScore(double distanceKm, LocalDate expiryDate, int quantity) {
        double distanceScore = Math.max(0, 50 - Math.min(distanceKm, 50));
        double urgencyScore = 0;
        if (expiryDate != null) {
            long days = ChronoUnit.DAYS.between(LocalDate.now(), expiryDate);
            urgencyScore = Math.max(0, 25 - Math.min(Math.max(days, 0), 180) * 25 / 180.0);
        }
        double quantityScore = Math.min(15, Math.max(0, quantity) / 10.0);
        return Math.round((distanceScore + urgencyScore + quantityScore + 10) * 10.0) / 10.0;
    }

    private double haversineDistance(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    private String buildDirectionsUrl(String origin, String destination) {
        try {
            String encodedOrigin = URLEncoder.encode(origin.trim(), StandardCharsets.UTF_8);
            String encodedDest = URLEncoder.encode(destination.trim(), StandardCharsets.UTF_8);
            return "https://www.google.com/maps/dir/?api=1&origin=" + encodedOrigin + "&destination=" + encodedDest + "&travelmode=driving";
        } catch (Exception e) {
            return "#";
        }
    }

    private List<String> getImageUrls(Long donationId) {
        return imageRepository.findByDonationId(donationId).stream()
                .map(MedicineImage::getImageUrl)
                .toList();
    }

    private boolean equalIgnoreCase(String a, String b) {
        if (a == null && b == null) return true;
        if (a == null || b == null) return false;
        return a.trim().equalsIgnoreCase(b.trim());
    }
}
