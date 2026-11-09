package com.medicycle.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Pharmacist confirmation that the physically delivered medicine was verified and received. */
@Data
public class DeliveryReceiptRequest {

    @NotNull
    @Min(1)
    private Integer receivedQuantity;

    private String remarks;
}
