package com.medicycle.service;

import com.medicycle.entity.*;
import com.medicycle.enums.*;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DeliveryCreationServiceTest {

    @Mock private DeliveryRepository deliveryRepository;
    @Mock private UserRepository userRepository;
    @Mock private DeliveryService deliveryService;

    private DeliveryCreationService service;
    private User pharmacy;
    private User donor;
    private User recipient;
    private MedicineDonation donation;
    private MedicineRequest request;

    @BeforeEach
    void setUp() {
        service = new DeliveryCreationService(deliveryRepository, userRepository, deliveryService);
        pharmacy = User.builder().id(2L)
                .role(Role.builder().roleName(RoleType.PHARMACY).build())
                .isVerified(true).address("Pharmacy address").city("Pune").build();
        donor = User.builder().id(1L)
                .role(Role.builder().roleName(RoleType.DONOR).build())
                .address("Donor address").city("Mumbai").build();
        recipient = User.builder().id(3L)
                .role(Role.builder().roleName(RoleType.RECIPIENT).build())
                .address("Recipient address").city("Nashik").build();
        Medicine medicine = Medicine.builder().id(5L).medicineName("Medicine").build();
        donation = MedicineDonation.builder().id(10L).donor(donor).medicine(medicine)
                .quantity(2).status(DonationStatus.APPROVED).build();
        request = MedicineRequest.builder().id(20L).recipient(recipient).medicine(medicine)
                .requestedQuantity(1).status(RequestStatus.APPROVED).build();
    }

    @Test
    void createsDonorToPharmacyOnceAndNotifiesPartners() {
        Delivery saved = Delivery.builder().id(100L).build();
        when(deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(10L)).thenReturn(Optional.empty());
        when(userRepository.findById(2L)).thenReturn(Optional.of(pharmacy));
        when(deliveryRepository.save(any(Delivery.class))).thenReturn(saved);

        Delivery result = service.createDonorToPharmacyDelivery(donation, 2L);

        assertSame(saved, result);
        verify(deliveryRepository).save(argThat(d ->
                d.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                        && d.getPickupAddress().equals("Donor address")
                        && d.getDestinationAddress().equals("Pharmacy address")));
        verify(deliveryService).notifyEligiblePartners(100L);
    }

    @Test
    void repeatedDonationApprovalReusesExistingDelivery() {
        Delivery existing = Delivery.builder().id(100L).build();
        when(deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(10L)).thenReturn(Optional.of(existing));

        assertSame(existing, service.createDonorToPharmacyDelivery(donation, 2L));
        verify(deliveryRepository, never()).save(any());
        verifyNoInteractions(userRepository, deliveryService);
    }

    @Test
    void createsPharmacyToRecipientWithPrivateAddressSnapshots() {
        Delivery saved = Delivery.builder().id(101L).build();
        when(deliveryRepository.findFirstByMedicineRequestIdOrderByCreatedAtAsc(20L)).thenReturn(Optional.empty());
        when(userRepository.findById(2L)).thenReturn(Optional.of(pharmacy));
        when(deliveryRepository.save(any(Delivery.class))).thenReturn(saved);

        service.createPharmacyToRecipientDelivery(request, 2L);

        verify(deliveryRepository).save(argThat(d ->
                d.getDeliveryType() == DeliveryType.PHARMACY_TO_RECIPIENT
                        && d.getPickupAddress().equals("Pharmacy address")
                        && d.getDestinationAddress().equals("Recipient address")));
        verify(deliveryService).notifyEligiblePartners(101L);
    }

    @Test
    void missingAddressFailsBeforePersistingDelivery() {
        donor.setAddress(null);
        when(deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(10L)).thenReturn(Optional.empty());
        when(userRepository.findById(2L)).thenReturn(Optional.of(pharmacy));

        assertThrows(IllegalStateException.class,
                () -> service.createDonorToPharmacyDelivery(donation, 2L));
        verify(deliveryRepository, never()).save(any());
        verifyNoInteractions(deliveryService);
    }
}
