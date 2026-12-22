package com.medicycle.entity;

import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class DeliveryTest {

    @Test
    void donorToPharmacyDelivery_setsAvailableStatusAndActiveSourceKey() {
        MedicineDonation donation = MedicineDonation.builder()
                .id(12L)
                .status(DonationStatus.APPROVED)
                .build();
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .donation(donation)
                .pickupAddress("Donor address")
                .destinationAddress("Pharmacy address")
                .build();

        delivery.onCreate();

        assertEquals(DeliveryStatus.AVAILABLE, delivery.getStatus());
        assertEquals("D:12", delivery.getActiveSourceKey());
        assertNotNull(delivery.getCreatedAt());
        assertNotNull(delivery.getUpdatedAt());
    }

    @Test
    void pharmacyToRecipientDelivery_usesRequestSource() {
        MedicineRequest request = MedicineRequest.builder()
                .id(21L)
                .status(RequestStatus.APPROVED)
                .build();
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                .medicineRequest(request)
                .pickupAddress("Pharmacy address")
                .destinationAddress("Recipient address")
                .build();

        delivery.onCreate();

        assertEquals("R:21", delivery.getActiveSourceKey());
    }

    @Test
    void dispensingAllowsAnExistingDeliveryToContinueButCannotStartAnother() {
        MedicineRequest request = MedicineRequest.builder().id(21L).status(RequestStatus.APPROVED).build();
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                .medicineRequest(request)
                .pickupAddress("Pharmacy address")
                .destinationAddress("Recipient address")
                .build();
        delivery.onCreate();
        request.setStatus(RequestStatus.COMPLETED);
        assertThrows(IllegalStateException.class, delivery::onCreate);
        delivery.setStatus(DeliveryStatus.IN_TRANSIT);
        delivery.setPickedUpAt(java.time.LocalDateTime.now());
        assertDoesNotThrow(delivery::onUpdate);
        delivery.setStatus(DeliveryStatus.DELIVERED);
        delivery.setDeliveredAt(java.time.LocalDateTime.now());
        assertDoesNotThrow(delivery::onUpdate);
    }

    @Test
    void sourceMustMatchDeliveryType() {
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .medicineRequest(MedicineRequest.builder().id(21L).build())
                .pickupAddress("Donor address")
                .destinationAddress("Pharmacy address")
                .build();

        assertThrows(IllegalStateException.class, delivery::onCreate);
    }

    @Test
    void unapprovedDonationIsRejected() {
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .donation(MedicineDonation.builder().id(12L).status(DonationStatus.PENDING).build())
                .pickupAddress("Donor address")
                .destinationAddress("Pharmacy address")
                .build();

        assertThrows(IllegalStateException.class, delivery::onCreate);
    }

    @Test
    void unapprovedRequestIsRejected() {
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                .medicineRequest(MedicineRequest.builder().id(21L).status(RequestStatus.PENDING).build())
                .pickupAddress("Pharmacy address")
                .destinationAddress("Recipient address")
                .build();

        assertThrows(IllegalStateException.class, delivery::onCreate);
    }

    @Test
    void newDeliveryMustStartAvailable() {
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.ASSIGNED)
                .donation(MedicineDonation.builder().id(12L).status(DonationStatus.APPROVED).build())
                .pickupAddress("Donor address")
                .destinationAddress("Pharmacy address")
                .build();

        assertThrows(IllegalStateException.class, delivery::onCreate);
    }

    @Test
    void blankAddressIsRejected() {
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .donation(MedicineDonation.builder().id(12L).build())
                .pickupAddress(" ")
                .destinationAddress("Pharmacy address")
                .build();

        assertThrows(IllegalStateException.class, delivery::onCreate);
    }

    @Test
    void historicalDeliveryReleasesActiveSourceKey() {
        MedicineDonation donation = MedicineDonation.builder()
                .id(12L)
                .status(DonationStatus.APPROVED)
                .build();
        Delivery delivery = Delivery.builder()
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .donation(donation)
                .pickupAddress("Donor address")
                .destinationAddress("Pharmacy address")
                .build();
        delivery.onCreate();
        delivery.setStatus(DeliveryStatus.DELIVERED);
        delivery.setPickedUpAt(java.time.LocalDateTime.now().minusHours(1));
        delivery.setDeliveredAt(java.time.LocalDateTime.now());

        delivery.onUpdate();

        assertNull(delivery.getActiveSourceKey());
    }
}
