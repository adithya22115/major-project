package com.medicycle.dto.response;

import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import lombok.Builder;
import lombok.Value;

import java.time.LocalDate;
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
    Long pharmacyId;
    String pharmacyName;
    String medicineName;
    String batchNumber;
    LocalDate expiryDate;
    Integer quantity;
    Integer receivedQuantity;
    LocalDateTime receiptConfirmedAt;
    String inventoryQrToken;
    String inventoryQrFileName;
    Boolean receiptRejected;
    String receiptRemarks;
    String pickupAddress;
    String pickupCity;
    String pickupState;
    String pickupPincode;
    String pickupContactName;
    String pickupContactPhone;
    String destinationAddress;
    String destinationCity;
    String destinationState;
    String destinationPincode;
    String destinationContactName;
    String destinationContactPhone;
    String routeInstruction;
    String deliveryNotes;
    String proofOfDeliveryReference;
    DeliveryLocationResponse currentLocation;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    LocalDateTime pickedUpAt;
    LocalDateTime deliveredAt;
}
