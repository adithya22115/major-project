package com.medicycle.dto.response;

import lombok.Builder;
import lombok.Value;

import java.time.LocalDateTime;

/** Authorized QR data for a received inventory batch. */
@Value
@Builder
public class DeliveryReceiptQrResponse {
    Long deliveryId;
    Long medicineId;
    String medicineName;
    String batchNumber;
    String inventoryQrToken;
    String fileName;
    String qrPayload;
    LocalDateTime receiptConfirmedAt;
}
