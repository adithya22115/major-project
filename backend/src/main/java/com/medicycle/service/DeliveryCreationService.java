package com.medicycle.service;

import com.medicycle.entity.Delivery;
import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.MedicineRequest;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DeliveryCreationService {

    private final DeliveryRepository deliveryRepository;
    private final UserRepository userRepository;
    private final DeliveryService deliveryService;

    @Transactional
    public Delivery createDonorToPharmacyDelivery(MedicineDonation donation, Long pharmacyId) {
        return deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(donation.getId())
                .orElseGet(() -> {
                    if (donation.getStatus() != DonationStatus.APPROVED) {
                        throw new IllegalStateException("Only approved donations can create deliveries");
                    }
                    User pharmacy = getApprovedPharmacy(pharmacyId);
                    User donor = donation.getDonor();

                    Delivery delivery = Delivery.builder()
                            .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                            .donation(donation)
                            .pharmacy(pharmacy)
                            .pickupAddress(resolveAddress(donor, "donor"))
                            .pickupCity(donor.getCity())
                            .pickupState(donor.getState())
                            .pickupPincode(donor.getPincode())
                            .pickupContactName(donor.getName())
                            .pickupContactPhone(donor.getPhone())
                            .destinationAddress(resolveAddress(pharmacy, "pharmacy"))
                            .destinationCity(pharmacy.getCity())
                            .destinationState(pharmacy.getState())
                            .destinationPincode(pharmacy.getPincode())
                            .destinationContactName(pharmacy.getName())
                            .destinationContactPhone(pharmacy.getPhone())
                            .deliveryNotes("Go to the donor first to collect the approved medicine donation, then deliver it to the verifying pharmacy.")
                            .build();
                    Delivery saved = deliveryRepository.save(delivery);
                    deliveryService.notifyEligiblePartners(saved.getId());
                    return saved;
                });
    }

    @Transactional
    public Delivery createPharmacyToRecipientDelivery(MedicineRequest request, Long pharmacyId) {
        return deliveryRepository.findFirstByMedicineRequestIdOrderByCreatedAtAsc(request.getId())
                .orElseGet(() -> {
                    if (request.getStatus() != RequestStatus.APPROVED) {
                        throw new IllegalStateException("Only approved requests can create deliveries");
                    }
                    User pharmacy = getApprovedPharmacy(pharmacyId);
                    User recipient = request.getRecipient();

                    Delivery delivery = Delivery.builder()
                            .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                            .medicineRequest(request)
                            .pharmacy(pharmacy)
                            .pickupAddress(resolveAddress(pharmacy, "pharmacy"))
                            .pickupCity(pharmacy.getCity())
                            .pickupState(pharmacy.getState())
                            .pickupPincode(pharmacy.getPincode())
                            .pickupContactName(pharmacy.getName())
                            .pickupContactPhone(pharmacy.getPhone())
                            .destinationAddress(resolveAddress(recipient, "recipient"))
                            .destinationCity(recipient.getCity())
                            .destinationState(recipient.getState())
                            .destinationPincode(recipient.getPincode())
                            .destinationContactName(recipient.getName())
                            .destinationContactPhone(recipient.getPhone())
                            .deliveryNotes("Go to the pharmacy first to collect the approved medicine, then deliver it to the recipient.")
                            .build();
                    Delivery saved = deliveryRepository.save(delivery);
                    deliveryService.notifyEligiblePartners(saved.getId());
                    return saved;
                });
    }

    private User getApprovedPharmacy(Long pharmacyId) {
        User pharmacy = userRepository.findById(pharmacyId)
                .orElseThrow(() -> new ResourceNotFoundException("Pharmacy not found: " + pharmacyId));
        if (pharmacy.getRole() == null
                || pharmacy.getRole().getRoleName() != RoleType.PHARMACY
                || !pharmacy.isVerified()) {
            throw new IllegalArgumentException("An approved pharmacy is required to create a delivery");
        }
        return pharmacy;
    }

    /**
     * Uses the full street address when the profile has one. If only locality details are
     * available (city / state / pincode captured at signup) the job is still created and the
     * agent is told the street address was not shared, so approvals are never blocked.
     */
    private String resolveAddress(User user, String party) {
        if (user == null) {
            throw new IllegalStateException("A " + party + " address is required before delivery creation");
        }
        if (user.getAddress() != null && !user.getAddress().isBlank()) {
            return user.getAddress().trim();
        }
        boolean hasLocality = java.util.stream.Stream.of(user.getCity(), user.getState(), user.getPincode())
                .anyMatch(part -> part != null && !part.isBlank());
        if (!hasLocality) {
            throw new IllegalStateException("A " + party + " address is required before delivery creation");
        }
        return "Street address not shared";
    }
}
