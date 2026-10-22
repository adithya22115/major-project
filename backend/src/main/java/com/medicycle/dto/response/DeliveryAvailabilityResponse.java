package com.medicycle.dto.response;

import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import lombok.Builder;
import lombok.Value;

import java.time.LocalDateTime;

@Value
@Builder
public class DeliveryAvailabilityResponse {
    Long id;
    DeliveryType deliveryType;
    DeliveryStatus status;
    String pickupCity;
    String pickupState;
    String destinationCity;
    String destinationState;
    LocalDateTime createdAt;
}
