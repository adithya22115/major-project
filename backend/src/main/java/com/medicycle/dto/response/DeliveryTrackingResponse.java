package com.medicycle.dto.response;

import com.medicycle.enums.DeliveryStatus;
import lombok.Builder;
import lombok.Value;

import java.time.LocalDateTime;

@Value
@Builder
public class DeliveryTrackingResponse {
    Long deliveryId;
    DeliveryStatus status;
    String medicineName;
    Integer quantity;
    String destinationAddress;
    String destinationCity;
    String destinationState;
    String destinationPincode;
    DeliveryLocationResponse partnerLocation;
    LocalDateTime lastUpdatedAt;
}
