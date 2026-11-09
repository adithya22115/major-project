package com.medicycle.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/** Pharmacist rejection of a physically delivered medicine that cannot enter inventory. */
@Data
public class DeliveryReceiptRejectionRequest {

    @NotBlank
    private String remarks;
}
