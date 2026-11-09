package com.medicycle.dto.response;

import lombok.Builder;
import lombok.Value;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Result of a successful pharmacist receipt confirmation, including the inventory QR details. */
@Value
@Builder
public class DeliveryReceiptResponse {
    Long deliveryId;
    Long donationId;
    Long medicineId;
    String medicineName;
    String batchNumber;
    LocalDate expiryDate;
    Integer receivedQuantity;
    Integer availableQuantity;
    LocalDateTime receiptConfirmedAt;
    String inventoryQrToken;
    String inventoryQrFileName;
    String qrPayload;
}
