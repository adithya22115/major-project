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
    String medicineName;
    Integer quantity;
    String pickupAddress;
    String pickupCity;
    String pickupState;
    String pickupContactName;
    String pickupContactPhone;
    String destinationAddress;
    String destinationCity;
    String destinationState;
    String destinationContactName;
    String destinationContactPhone;
    String routeInstruction;
    LocalDateTime createdAt;
}
