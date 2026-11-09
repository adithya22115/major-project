package com.medicycle.dto.response;

import lombok.Builder;
import lombok.Value;

import java.time.LocalDateTime;

@Value
@Builder
public class DeliveryLocationResponse {
    Double latitude;
    Double longitude;
    Double accuracy;
    LocalDateTime capturedAt;
    boolean stale;
}
