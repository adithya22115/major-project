package com.medicycle.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medicycle.dto.request.DeliveryReceiptRejectionRequest;
import com.medicycle.dto.request.DeliveryReceiptRequest;
import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.request.DeliveryLocationUpdateRequest;
import com.medicycle.dto.response.DeliveryAvailabilityResponse;
import com.medicycle.dto.response.DeliveryLocationResponse;
import com.medicycle.dto.response.DeliveryReceiptQrResponse;
import com.medicycle.dto.response.DeliveryReceiptResponse;
import com.medicycle.dto.response.DeliveryResponse;
import com.medicycle.dto.response.DeliveryTrackingResponse;
import com.medicycle.entity.Delivery;
import com.medicycle.entity.DeliveryLocation;
import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.DeliveryLocationRepository;
import com.medicycle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DeliveryService {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final DeliveryRepository deliveryRepository;
    private final DeliveryLocationRepository deliveryLocationRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final InventoryService inventoryService;

    private static final int MAX_LOCATION_HISTORY = 20;
    private static final long LOCATION_STALE_MINUTES = 2;

    @Transactional(readOnly = true)
    public Page<DeliveryAvailabilityResponse> getAvailableDeliveries(Pageable pageable) {
        return deliveryRepository.findByStatusOrderByCreatedAtAscIdAsc(DeliveryStatus.AVAILABLE, pageable)
                .map(this::toAvailabilityResponse);
    }

    @Transactional
    public DeliveryResponse acceptDelivery(Long deliveryId, Long partnerId) {
        User partner = getEligiblePartner(partnerId);
        Delivery current = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (partnerId.equals(current.getAssignedPartner() == null
                ? null : current.getAssignedPartner().getId())) {
            return toResponse(current);
        }
        if (current.getStatus() != DeliveryStatus.AVAILABLE || current.getAssignedPartner() != null) {
            throw new IllegalStateException("Delivery is no longer available");
        }

        int claimed = deliveryRepository.claimAvailable(deliveryId, partner);
        if (claimed != 1) {
            throw new IllegalStateException("Delivery is no longer available");
        }
        return toResponse(deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId)));
    }

    @Transactional(readOnly = true)
    public Page<DeliveryResponse> getAssignedDeliveries(Long partnerId, Pageable pageable) {
        getEligiblePartner(partnerId);
        return deliveryRepository.findByAssignedPartnerIdOrderByCreatedAtDescIdDesc(partnerId, pageable)
                .map(this::toResponse);
    }

    @Transactional
    public DeliveryResponse updateStatus(Long deliveryId, Long partnerId, DeliveryStatusUpdateRequest request) {
        getEligiblePartner(partnerId);
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getAssignedPartner() == null
                || !partnerId.equals(delivery.getAssignedPartner().getId())) {
            throw new IllegalArgumentException("Delivery is not assigned to this partner");
        }

        DeliveryStatus next = request.getStatus();
        if (delivery.getStatus() == DeliveryStatus.ASSIGNED && next == DeliveryStatus.IN_TRANSIT) {
            delivery.setPickedUpAt(LocalDateTime.now());
        } else if (delivery.getStatus() == DeliveryStatus.IN_TRANSIT && next == DeliveryStatus.DELIVERED) {
            delivery.setDeliveredAt(LocalDateTime.now());
        } else {
            throw new IllegalStateException("Invalid delivery status transition");
        }
        delivery.setStatus(next);
        Delivery saved = deliveryRepository.save(delivery);
        auditService.log(saved.getAssignedPartner(), "DELIVERY_STATUS_UPDATED", "Delivery", deliveryId);
        if (next == DeliveryStatus.DELIVERED && saved.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                && saved.getPharmacy() != null) {
            notificationService.createNotification(
                    saved.getPharmacy(),
                    "Incoming delivery",
                    "Delivery #" + saved.getId() + " has been handed over. Verify the medicine physically and confirm receipt to add it to inventory.",
                    "DELIVERY");
        }
        return toResponse(saved);
    }

    @Transactional
    public DeliveryResponse updateLocation(Long deliveryId, Long partnerId, DeliveryLocationUpdateRequest request) {
        User partner = getEligiblePartner(partnerId);
        if (request.getLatitude() == null || request.getLongitude() == null
                || !Double.isFinite(request.getLatitude()) || !Double.isFinite(request.getLongitude())
                || (request.getAccuracy() != null && !Double.isFinite(request.getAccuracy()))) {
            throw new IllegalArgumentException("Location coordinates must be finite values");
        }
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getAssignedPartner() == null
                || !partnerId.equals(delivery.getAssignedPartner().getId())) {
            throw new IllegalArgumentException("Delivery is not assigned to this partner");
        }
        if (delivery.getStatus() != DeliveryStatus.ASSIGNED
                && delivery.getStatus() != DeliveryStatus.IN_TRANSIT) {
            throw new IllegalStateException("Location updates are only allowed for active deliveries");
        }

        DeliveryLocation location = deliveryLocationRepository.save(DeliveryLocation.builder()
                .delivery(delivery)
                .partner(partner)
                .latitude(request.getLatitude())
                .longitude(request.getLongitude())
                .accuracy(request.getAccuracy())
                .capturedAt(LocalDateTime.now())
                .build());

        List<DeliveryLocation> history = deliveryLocationRepository
                .findByDeliveryIdOrderByCapturedAtDesc(deliveryId);
        if (history.size() > MAX_LOCATION_HISTORY) {
            deliveryLocationRepository.deleteAll(history.subList(MAX_LOCATION_HISTORY, history.size()));
        }
        auditService.log(partner, "DELIVERY_LOCATION_UPDATED", "Delivery", deliveryId);
        return toResponse(delivery);
    }

    @Transactional(readOnly = true)
    public DeliveryTrackingResponse getRecipientTracking(Long deliveryId, Long recipientId) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getDeliveryType() != DeliveryType.PHARMACY_TO_RECIPIENT
                || delivery.getMedicineRequest() == null
                || delivery.getMedicineRequest().getRecipient() == null
                || !recipientId.equals(delivery.getMedicineRequest().getRecipient().getId())
                || (delivery.getStatus() != DeliveryStatus.ASSIGNED
                    && delivery.getStatus() != DeliveryStatus.IN_TRANSIT)) {
            throw new ResourceNotFoundException("Active delivery not found");
        }

        DeliveryLocationResponse location = latestLocation(deliveryId);
        return toTrackingResponse(delivery, location);
    }

    @Transactional(readOnly = true)
    public List<DeliveryTrackingResponse> getRecipientTrackings(Long recipientId) {
        return deliveryRepository
                .findByMedicineRequestRecipientIdAndStatusInOrderByCreatedAtDesc(
                        recipientId,
                        Set.of(DeliveryStatus.ASSIGNED, DeliveryStatus.IN_TRANSIT))
                .stream()
                .map(delivery -> toTrackingResponse(delivery, latestLocation(delivery.getId())))
                .toList();
    }

    private DeliveryTrackingResponse toTrackingResponse(
            Delivery delivery, DeliveryLocationResponse location) {
        return DeliveryTrackingResponse.builder()
                .deliveryId(delivery.getId())
                .status(delivery.getStatus())
                .medicineName(delivery.getMedicineRequest().getMedicine().getMedicineName())
                .quantity(delivery.getMedicineRequest().getRequestedQuantity())
                .destinationAddress(delivery.getDestinationAddress())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .destinationPincode(delivery.getDestinationPincode())
                .partnerLocation(location)
                .lastUpdatedAt(location == null ? null : location.getCapturedAt())
                .build();
    }

    /** Deliveries for the signed-in pharmacy that are on the way or awaiting receipt confirmation. */
    @Transactional(readOnly = true)
    public List<DeliveryResponse> getIncomingDeliveries(Long actorId) {
        User actor = getReceiptPharmacist(actorId);
        Long pharmacyId = isAdmin(actor) ? null : actor.getId();
        return deliveryRepository.findIncomingForPharmacy(pharmacyId).stream()
                .map(this::toResponse)
                .toList();
    }

    /** Deliveries already received into inventory by the signed-in pharmacy. */
    @Transactional(readOnly = true)
    public List<DeliveryResponse> getReceivedDeliveries(Long actorId) {
        User actor = getReceiptPharmacist(actorId);
        Long pharmacyId = isAdmin(actor) ? null : actor.getId();
        return deliveryRepository.findReceivedForPharmacy(pharmacyId).stream()
                .map(this::toResponse)
                .toList();
    }

    /**
     * Pharmacist physically receives a donated medicine. Inventory is credited exactly once, and
     * the inventory QR identity is created only after the receipt is recorded.
     */
    @Transactional
    public DeliveryReceiptResponse confirmReceipt(Long deliveryId, Long actorId, DeliveryReceiptRequest request) {
        User actor = getReceiptPharmacist(actorId);
        Delivery delivery = deliveryRepository.findByIdForUpdate(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));
        requireDonationDelivery(delivery);
        requireOwningPharmacy(delivery, actor);

        if (Boolean.TRUE.equals(delivery.getReceiptRejected())) {
            throw new IllegalStateException("Receipt for this delivery was rejected");
        }
        // Repeated confirmation must never credit inventory twice; return the existing result.
        if (delivery.getReceiptConfirmedAt() != null) {
            return toReceiptResponse(delivery, inventoryService.getAvailableQuantity(delivery.getDonation().getMedicine()));
        }
        if (delivery.getStatus() != DeliveryStatus.DELIVERED) {
            throw new IllegalStateException("The delivery must be handed over at the pharmacy before receipt confirmation");
        }

        MedicineDonation donation = delivery.getDonation();
        if (donation.getStatus() != DonationStatus.APPROVED) {
            throw new IllegalStateException("Only an accepted donation can be received into inventory");
        }
        if (donation.getExpiryDate() == null) {
            throw new IllegalStateException("The donation has no expiry date and cannot be added to inventory");
        }
        if (donation.getExpiryDate().isBefore(LocalDate.now())) {
            throw new IllegalStateException("The delivered medicine has expired and cannot be received");
        }

        int receivedQuantity = request.getReceivedQuantity();
        if (receivedQuantity > donation.getQuantity()) {
            throw new IllegalStateException("The received quantity cannot exceed the donated quantity");
        }

        int availableQuantity = inventoryService.addReceivedQuantity(donation.getMedicine(), receivedQuantity);

        delivery.setReceiptConfirmedAt(LocalDateTime.now());
        delivery.setReceivedQuantity(receivedQuantity);
        delivery.setReceiptRemarks(request.getRemarks());
        if (delivery.getInventoryQrToken() == null) {
            delivery.setInventoryQrToken(UUID.randomUUID().toString());
        }
        if (delivery.getInventoryQrFileName() == null) {
            delivery.setInventoryQrFileName(buildInventoryQrFileName(donation));
        }
        deliveryRepository.save(delivery);

        notificationService.createNotification(
                donation.getDonor(),
                "Donation received",
                "Your donation of " + donation.getMedicine().getMedicineName()
                        + " was physically verified and received by the pharmacy.",
                "DONATION");

        return toReceiptResponse(delivery, availableQuantity);
    }

    /** Pharmacist rejects the physical medicine; nothing is added to inventory. */
    @Transactional
    public DeliveryResponse rejectReceipt(Long deliveryId, Long actorId, DeliveryReceiptRejectionRequest request) {
        User actor = getReceiptPharmacist(actorId);
        Delivery delivery = deliveryRepository.findByIdForUpdate(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));
        requireDonationDelivery(delivery);
        requireOwningPharmacy(delivery, actor);

        if (delivery.getReceiptConfirmedAt() != null) {
            throw new IllegalStateException("This delivery was already received into inventory");
        }
        if (delivery.getStatus() != DeliveryStatus.DELIVERED) {
            throw new IllegalStateException("Only a handed-over delivery can be rejected at receipt");
        }

        MedicineDonation donation = delivery.getDonation();
        delivery.setReceiptRejected(true);
        delivery.setReceiptRemarks(request.getRemarks());
        deliveryRepository.save(delivery);

        donation.setStatus(DonationStatus.REJECTED);
        notificationService.createNotification(
                donation.getDonor(),
                "Donation rejected at receipt",
                "Your donation of " + donation.getMedicine().getMedicineName()
                        + " could not be received: " + request.getRemarks(),
                "DONATION");

        return toResponse(delivery);
    }

    /** Authorized inventory QR data for a received delivery. */
    @Transactional(readOnly = true)
    public DeliveryReceiptQrResponse getReceiptQr(Long deliveryId, Long actorId) {
        User actor = getReceiptPharmacist(actorId);
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));
        requireDonationDelivery(delivery);
        requireOwningPharmacy(delivery, actor);
        if (delivery.getReceiptConfirmedAt() == null || Boolean.TRUE.equals(delivery.getReceiptRejected())) {
            throw new IllegalStateException("The inventory QR code is available only after receipt confirmation");
        }
        MedicineDonation donation = delivery.getDonation();
        return DeliveryReceiptQrResponse.builder()
                .deliveryId(delivery.getId())
                .medicineId(donation.getMedicine().getId())
                .medicineName(donation.getMedicine().getMedicineName())
                .batchNumber(donation.getBatchNumber())
                .inventoryQrToken(delivery.getInventoryQrToken())
                .fileName(delivery.getInventoryQrFileName())
                .qrPayload(buildInventoryQrPayload(delivery))
                .receiptConfirmedAt(delivery.getReceiptConfirmedAt())
                .build();
    }

    @Transactional
    public void notifyEligiblePartners(Long deliveryId) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));
        if (delivery.getStatus() != DeliveryStatus.AVAILABLE || delivery.getAssignedPartner() != null) {
            throw new IllegalStateException("Only available deliveries can notify partners");
        }

        List<User> partners = new java.util.ArrayList<>(userRepository.findByRole_RoleName(RoleType.PHARMACY));
        partners.addAll(userRepository.findByRole_RoleName(RoleType.DELIVERY_PARTNER));
        partners = partners.stream().filter(User::isVerified).toList();
        LocalDateTime notificationWindow = LocalDateTime.now().minusMinutes(1);
        String message = buildJobSummary(delivery);
        for (User partner : partners) {
            notificationService.createNotificationIfAbsentRecently(
                    partner,
                    "Delivery available",
                    message,
                    "DELIVERY_AVAILABLE",
                    notificationWindow);
        }
    }

    /** Full handoff briefing for the delivery partner: who to meet first, where, and on which number. */
    private String buildJobSummary(Delivery delivery) {
        String summary = routeInstruction(delivery);
        String pickupContact = contactLine(pickupContactName(delivery), pickupContactPhone(delivery));
        String destinationContact = contactLine(destinationContactName(delivery), destinationContactPhone(delivery));
        if (!pickupContact.isBlank()) {
            summary += " Pickup contact: " + pickupContact + ".";
        }
        if (!destinationContact.isBlank()) {
            summary += " Drop contact: " + destinationContact + ".";
        }
        return summary;
    }

    private String routeInstruction(Delivery delivery) {
        String pickupPlace = place(delivery.getPickupAddress(), delivery.getPickupCity());
        String destinationPlace = place(delivery.getDestinationAddress(), delivery.getDestinationCity());
        if (delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY) {
            return "Reach the donor first at " + pickupPlace + ", then deliver the medicine to the pharmacy at " + destinationPlace + ".";
        }
        return "Reach the pharmacy first at " + pickupPlace + ", then deliver the medicine to the recipient at " + destinationPlace + ".";
    }

    private String place(String address, String city) {
        String place = address == null ? "" : address.trim();
        if (city != null && !city.isBlank()) {
            place = place.isBlank() ? city.trim() : place + ", " + city.trim();
        }
        return place.isBlank() ? "the address shared for this job" : place;
    }

    private String contactLine(String name, String phone) {
        String contactName = name == null ? "" : name.trim();
        String contactPhone = phone == null ? "" : phone.trim();
        if (contactName.isBlank()) {
            return contactPhone;
        }
        return contactPhone.isBlank() ? contactName : contactName + " (" + contactPhone + ")";
    }

    private String pickupContactName(Delivery delivery) {
        if (delivery.getPickupContactName() != null) {
            return delivery.getPickupContactName();
        }
        if (delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY && delivery.getDonation() != null) {
            return delivery.getDonation().getDonor().getName();
        }
        return null;
    }

    private String pickupContactPhone(Delivery delivery) {
        if (delivery.getPickupContactPhone() != null) {
            return delivery.getPickupContactPhone();
        }
        if (delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY && delivery.getDonation() != null) {
            return delivery.getDonation().getDonor().getPhone();
        }
        return null;
    }

    private String destinationContactName(Delivery delivery) {
        if (delivery.getDestinationContactName() != null) {
            return delivery.getDestinationContactName();
        }
        if (delivery.getDeliveryType() == DeliveryType.PHARMACY_TO_RECIPIENT && delivery.getMedicineRequest() != null) {
            return delivery.getMedicineRequest().getRecipient().getName();
        }
        return null;
    }

    private String destinationContactPhone(Delivery delivery) {
        if (delivery.getDestinationContactPhone() != null) {
            return delivery.getDestinationContactPhone();
        }
        if (delivery.getDeliveryType() == DeliveryType.PHARMACY_TO_RECIPIENT && delivery.getMedicineRequest() != null) {
            return delivery.getMedicineRequest().getRecipient().getPhone();
        }
        return null;
    }

    private User getReceiptPharmacist(Long actorId) {
        User user = userRepository.findById(actorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorId));
        if (user.getRole() == null || (user.getRole().getRoleName() != RoleType.PHARMACY
                && user.getRole().getRoleName() != RoleType.ADMIN)) {
            throw new IllegalArgumentException("Only verified pharmacy staff can confirm medicine receipt");
        }
        if (user.getRole().getRoleName() == RoleType.PHARMACY && !user.isVerified()) {
            throw new IllegalArgumentException("Only verified pharmacy staff can confirm medicine receipt");
        }
        return user;
    }

    private boolean isAdmin(User user) {
        return user.getRole() != null && user.getRole().getRoleName() == RoleType.ADMIN;
    }

    private void requireDonationDelivery(Delivery delivery) {
        if (delivery.getDeliveryType() != DeliveryType.DONOR_TO_PHARMACY || delivery.getDonation() == null) {
            throw new IllegalArgumentException("Only donor-to-pharmacy deliveries can be received into inventory");
        }
    }

    private void requireOwningPharmacy(Delivery delivery, User actor) {
        if (isAdmin(actor)) {
            return;
        }
        if (delivery.getPharmacy() != null && !delivery.getPharmacy().getId().equals(actor.getId())) {
            throw new IllegalArgumentException("This delivery belongs to another pharmacy");
        }
    }

    private DeliveryReceiptResponse toReceiptResponse(Delivery delivery, int availableQuantity) {
        MedicineDonation donation = delivery.getDonation();
        return DeliveryReceiptResponse.builder()
                .deliveryId(delivery.getId())
                .donationId(donation.getId())
                .medicineId(donation.getMedicine().getId())
                .medicineName(donation.getMedicine().getMedicineName())
                .batchNumber(donation.getBatchNumber())
                .expiryDate(donation.getExpiryDate())
                .receivedQuantity(delivery.getReceivedQuantity())
                .availableQuantity(availableQuantity)
                .receiptConfirmedAt(delivery.getReceiptConfirmedAt())
                .inventoryQrToken(delivery.getInventoryQrToken())
                .inventoryQrFileName(delivery.getInventoryQrFileName())
                .qrPayload(buildInventoryQrPayload(delivery))
                .build();
    }

    /** Non-sensitive inventory QR payload: medicine, batch, quantity, receipt identity only. */
    private String buildInventoryQrPayload(Delivery delivery) {
        MedicineDonation donation = delivery.getDonation();
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "INVENTORY");
        payload.put("token", delivery.getInventoryQrToken());
        payload.put("deliveryId", delivery.getId());
        payload.put("donationId", donation.getId());
        payload.put("medicineId", donation.getMedicine().getId());
        payload.put("medicineName", donation.getMedicine().getMedicineName());
        payload.put("batchNumber", donation.getBatchNumber());
        payload.put("expiryDate", donation.getExpiryDate() == null ? null : donation.getExpiryDate().toString());
        payload.put("quantity", delivery.getReceivedQuantity());
        payload.put("receivedAt", delivery.getReceiptConfirmedAt() == null ? null : delivery.getReceiptConfirmedAt().toString());
        payload.put("pharmacyId", delivery.getPharmacy() == null ? null : delivery.getPharmacy().getId());
        try {
            return OBJECT_MAPPER.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Unable to build the inventory QR payload", ex);
        }
    }

    private String buildInventoryQrFileName(MedicineDonation donation) {
        String medicine = donation.getMedicine().getMedicineName().replaceAll("[^a-zA-Z0-9]+", "_").replaceAll("^_|_$", "");
        String batch = donation.getBatchNumber() == null || donation.getBatchNumber().isBlank()
                ? "BATCH"
                : donation.getBatchNumber().replaceAll("[^a-zA-Z0-9]+", "").toUpperCase();
        return "MediCycle_QR_" + medicine + "_" + batch + ".png";
    }

    private User getEligiblePartner(Long partnerId) {
        User user = userRepository.findById(partnerId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery partner not found: " + partnerId));
        if (user.getRole() == null
                || (user.getRole().getRoleName() != RoleType.PHARMACY
                    && user.getRole().getRoleName() != RoleType.DELIVERY_PARTNER)
                || !user.isVerified()) {
            throw new IllegalArgumentException("Only verified pharmacy partners can access deliveries");
        }
        return user;
    }

    private DeliveryAvailabilityResponse toAvailabilityResponse(Delivery delivery) {
        return DeliveryAvailabilityResponse.builder()
                .id(delivery.getId())
                .deliveryType(delivery.getDeliveryType())
                .status(delivery.getStatus())
                .medicineName(delivery.getDonation() != null
                        ? delivery.getDonation().getMedicine().getMedicineName()
                        : delivery.getMedicineRequest() != null
                                ? delivery.getMedicineRequest().getMedicine().getMedicineName() : null)
                .quantity(delivery.getDonation() != null
                        ? delivery.getDonation().getQuantity()
                        : delivery.getMedicineRequest() != null
                                ? delivery.getMedicineRequest().getRequestedQuantity() : null)
                .pickupAddress(delivery.getPickupAddress())
                .pickupCity(delivery.getPickupCity())
                .pickupState(delivery.getPickupState())
                .pickupContactName(pickupContactName(delivery))
                .pickupContactPhone(pickupContactPhone(delivery))
                .destinationAddress(delivery.getDestinationAddress())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .destinationContactName(destinationContactName(delivery))
                .destinationContactPhone(destinationContactPhone(delivery))
                .routeInstruction(routeInstruction(delivery))
                .createdAt(delivery.getCreatedAt())
                .build();
    }

    private DeliveryResponse toResponse(Delivery delivery) {
        String medicineName = delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                && delivery.getDonation() != null
                && delivery.getDonation().getMedicine() != null
                ? delivery.getDonation().getMedicine().getMedicineName()
                : delivery.getMedicineRequest() != null && delivery.getMedicineRequest().getMedicine() != null
                ? delivery.getMedicineRequest().getMedicine().getMedicineName()
                : null;
        Integer quantity = delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                && delivery.getDonation() != null
                ? delivery.getDonation().getQuantity()
                : delivery.getMedicineRequest() == null ? null : delivery.getMedicineRequest().getRequestedQuantity();

        return DeliveryResponse.builder()
                .id(delivery.getId())
                .deliveryType(delivery.getDeliveryType())
                .status(delivery.getStatus())
                .assignedPartnerId(delivery.getAssignedPartner() == null ? null : delivery.getAssignedPartner().getId())
                .donationId(delivery.getDonation() == null ? null : delivery.getDonation().getId())
                .medicineRequestId(delivery.getMedicineRequest() == null ? null : delivery.getMedicineRequest().getId())
                .pharmacyId(delivery.getPharmacy() == null ? null : delivery.getPharmacy().getId())
                .pharmacyName(delivery.getPharmacy() == null ? null : delivery.getPharmacy().getName())
                .medicineName(delivery.getDonation() != null
                        ? delivery.getDonation().getMedicine().getMedicineName()
                        : delivery.getMedicineRequest() != null
                                ? delivery.getMedicineRequest().getMedicine().getMedicineName() : null)
                .batchNumber(delivery.getDonation() == null ? null : delivery.getDonation().getBatchNumber())
                .expiryDate(delivery.getDonation() == null ? null : delivery.getDonation().getExpiryDate())
                .quantity(delivery.getDonation() != null
                        ? delivery.getDonation().getQuantity()
                        : delivery.getMedicineRequest() != null
                                ? delivery.getMedicineRequest().getRequestedQuantity() : null)
                .receivedQuantity(delivery.getReceivedQuantity())
                .receiptConfirmedAt(delivery.getReceiptConfirmedAt())
                .inventoryQrToken(delivery.getInventoryQrToken())
                .inventoryQrFileName(delivery.getInventoryQrFileName())
                .receiptRejected(delivery.getReceiptRejected())
                .receiptRemarks(delivery.getReceiptRemarks())
                .pickupAddress(delivery.getPickupAddress())
                .pickupCity(delivery.getPickupCity())
                .pickupState(delivery.getPickupState())
                .pickupPincode(delivery.getPickupPincode())
                .pickupContactName(pickupContactName(delivery))
                .pickupContactPhone(pickupContactPhone(delivery))
                .destinationAddress(delivery.getDestinationAddress())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .destinationPincode(delivery.getDestinationPincode())
                .destinationContactName(destinationContactName(delivery))
                .destinationContactPhone(destinationContactPhone(delivery))
                .routeInstruction(routeInstruction(delivery))
                .deliveryNotes(delivery.getDeliveryNotes())
                .proofOfDeliveryReference(delivery.getProofOfDeliveryReference())
                .currentLocation(latestLocation(delivery.getId()))
                .createdAt(delivery.getCreatedAt())
                .updatedAt(delivery.getUpdatedAt())
                .pickedUpAt(delivery.getPickedUpAt())
                .deliveredAt(delivery.getDeliveredAt())
                .build();
    }

    private DeliveryLocationResponse latestLocation(Long deliveryId) {
        return java.util.Optional.ofNullable(
                        deliveryLocationRepository.findByDeliveryIdOrderByCapturedAtDesc(deliveryId))
                .orElse(List.of()).stream()
                .findFirst()
                .map(location -> DeliveryLocationResponse.builder()
                        .latitude(location.getLatitude())
                        .longitude(location.getLongitude())
                        .accuracy(location.getAccuracy())
                        .capturedAt(location.getCapturedAt())
                        .stale(location.getCapturedAt().isBefore(LocalDateTime.now().minusMinutes(LOCATION_STALE_MINUTES)))
                        .build())
                .orElse(null);
    }
}
