package com.medicycle.dto.response;

import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import lombok.Builder;
import lombok.Value;

import java.time.LocalDateTime;

@Value
@Builder
public class DeliveryResponse {
    Long id;
    DeliveryType deliveryType;
    DeliveryStatus status;
    Long assignedPartnerId;
    Long donationId;
    Long medicineRequestId;
    String pickupAddress;
    String pickupCity;
    String pickupState;
    String pickupPincode;
    String destinationAddress;
    String destinationCity;
    String destinationState;
    String destinationPincode;
    String deliveryNotes;
    String proofOfDeliveryReference;
    String pickupContactName;
    String pickupContactPhone;
    String destinationContactName;
    String destinationContactPhone;
    String medicineName;
    Integer quantity;
    DeliveryLocationResponse currentLocation;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    LocalDateTime pickedUpAt;
    LocalDateTime deliveredAt;
}
