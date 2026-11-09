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
                    requireAddress(donor, "donor");
                    requireAddress(pharmacy, "pharmacy");

                    Delivery delivery = Delivery.builder()
                            .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                            .donation(donation)
                            .pickupAddress(donor.getAddress())
                            .pickupCity(donor.getCity())
                            .pickupState(donor.getState())
                            .pickupPincode(donor.getPincode())
                            .pickupContactName(donor.getName())
                            .pickupContactPhone(donor.getPhone())
                            .destinationAddress(pharmacy.getAddress())
                            .destinationCity(pharmacy.getCity())
                            .destinationState(pharmacy.getState())
                            .destinationPincode(pharmacy.getPincode())
                            .destinationContactName(pharmacy.getName())
                            .destinationContactPhone(pharmacy.getPhone())
                            .deliveryNotes("Collect approved medicine donation and deliver to the verifying pharmacy.")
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
                    requireAddress(pharmacy, "pharmacy");
                    requireAddress(recipient, "recipient");

                    Delivery delivery = Delivery.builder()
                            .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                            .medicineRequest(request)
                            .pickupAddress(pharmacy.getAddress())
                            .pickupCity(pharmacy.getCity())
                            .pickupState(pharmacy.getState())
                            .pickupPincode(pharmacy.getPincode())
                            .pickupContactName(pharmacy.getName())
                            .pickupContactPhone(pharmacy.getPhone())
                            .destinationAddress(recipient.getAddress())
                            .destinationCity(recipient.getCity())
                            .destinationState(recipient.getState())
                            .destinationPincode(recipient.getPincode())
                            .destinationContactName(recipient.getName())
                            .destinationContactPhone(recipient.getPhone())
                            .deliveryNotes("Deliver approved medicine request to the recipient.")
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

    private void requireAddress(User user, String party) {
        if (user == null || user.getAddress() == null || user.getAddress().isBlank()) {
            throw new IllegalStateException("A complete " + party + " address is required before delivery creation");
        }
    }
}
