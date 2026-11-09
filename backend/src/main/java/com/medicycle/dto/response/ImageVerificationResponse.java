package com.medicycle.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ImageVerificationResponse {
    private String medicineName;
    private String batchNumber;
    private String dosage;
    private String genericName;
    private String brandName;
    private String medicineForm;
    private String manufacturer;
    private String expiryDate;
    private String manufactureDate;
    private Integer quantity;
    private Boolean requiresPrescription;
    private Double confidence;
    private Double overallConfidence;
    private Map<String, ImageFieldConfidence> fieldConfidence;
    private String analysisStatus;
    private boolean medicineNameMismatch;
    private boolean dosageMismatch;
    private boolean analysisAvailable;
    private boolean packagingAvailable;
    private boolean expiryExpired;
    private String decision;
    private List<String> warningFields;
    private List<String> warnings;
}
