package com.medicycle.service;

import com.medicycle.dto.request.DonationQrRequest;
import com.medicycle.dto.request.QrScanRequest;
import com.medicycle.dto.response.DonationQrResponse;
import com.medicycle.dto.response.QrScanResponse;
import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.MedicineRequest;
import com.medicycle.entity.User;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.MedicineDonationRepository;
import com.medicycle.repository.MedicineRequestRepository;
import com.medicycle.repository.UserRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DonationQrService {
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final MedicineDonationRepository donationRepository;
    private final MedicineRequestRepository requestRepository;
    private final UserRepository userRepository;
    private final MedicineRequestService requestService;
    private final AuditService auditService;

    @Transactional
    public DonationQrResponse createQr(Long donationId, DonationQrRequest request, Long actorId) {
        MedicineDonation donation = donationRepository.findById(donationId)
                .orElseThrow(() -> new ResourceNotFoundException("Donation not found: " + donationId));
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorId));
        requireStaff(actor);
        if (donation.getStatus() != DonationStatus.APPROVED) {
            throw new IllegalStateException("QR can only be created for an approved donation");
        }
        String donationBatch = donation.getBatchNumber() == null ? "" : donation.getBatchNumber().trim();
        String requestBatch = request.getBatchNumber() == null ? "" : request.getBatchNumber().trim();
        if (!donation.getDonor().getId().equals(request.getDonorId())
                || !donation.getMedicine().getMedicineName().equalsIgnoreCase(request.getMedicineName().trim())
                || !donationBatch.equalsIgnoreCase(requestBatch)
                || !Objects.equals(donation.getExpiryDate(), LocalDate.parse(request.getExpiryDate()))
                || donation.getQuantity() < request.getQuantity()
                || !"APPROVED".equalsIgnoreCase(request.getVerificationStatus())) {
            throw new IllegalArgumentException("QR details do not match the verified donation");
        }
        // Donor-submitted data is authoritative; only keep a photo when one is supplied.
        if (request.getPackagingPhotoUrl() != null && !request.getPackagingPhotoUrl().isBlank()) {
            donation.setPackagingPhotoUrl(request.getPackagingPhotoUrl());
        }
        if (donation.getQrCodeToken() == null) {
            donation.setQrCodeToken(UUID.randomUUID().toString());
        }
        if (donation.getQrCodeFileName() == null) {
            donation.setQrCodeFileName(buildQrFileName(donation));
        }
        donationRepository.save(donation);
        auditService.log(actor, "DONATION_QR_CREATED", "MedicineDonation", donationId);
        return toResponse(donation);
    }

    @Transactional
    public QrScanResponse validateAndDispense(QrScanRequest request, Long actorId) {
        String qrCodeToken = extractToken(request.getQrCodeToken());
        MedicineDonation donation = donationRepository.findByQrCodeToken(qrCodeToken)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or unknown donation QR code"));
        MedicineRequest medicineRequest = requestRepository.findById(request.getRequestId())
                .orElseThrow(() -> new ResourceNotFoundException("Medicine request not found: " + request.getRequestId()));
        User actor = userRepository.findById(actorId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + actorId));
        requireStaff(actor);
        if (donation.getStatus() != DonationStatus.APPROVED) {
            throw new IllegalStateException("This donation is not approved for distribution");
        }
        // Scanning the donation QR at handoff also approves a still-pending request. The medicine is
        // handed over at the counter, so no pharmacy-to-recipient delivery job is created here.
        if (medicineRequest.getStatus() == RequestStatus.PENDING) {
            requestService.approveForQr(medicineRequest.getId(), actorId, false);
        } else if (medicineRequest.getStatus() != RequestStatus.APPROVED) {
            throw new IllegalStateException("The recipient request must be approved before scanning");
        }
        int requested = medicineRequest.getRequestedQuantity();
        int remaining = donation.getQuantity() - (donation.getDistributedQuantity() == null ? 0 : donation.getDistributedQuantity());
        if (!donation.getMedicine().getId().equals(medicineRequest.getMedicine().getId())
                || !donation.getMedicine().getMedicineName().equalsIgnoreCase(medicineRequest.getMedicine().getMedicineName())
                || donation.getExpiryDate() == null
                || donation.getExpiryDate().isBefore(LocalDate.now())
                || remaining < requested) {
            throw new IllegalStateException("QR medicine, expiry date, or quantity does not match this request");
        }
        requestService.completeApprovedRequest(medicineRequest, actorId);
        donation.setDistributedQuantity((donation.getDistributedQuantity() == null ? 0 : donation.getDistributedQuantity()) + requested);
        if (donation.getDistributedQuantity() >= donation.getQuantity()) {
            donation.setStatus(DonationStatus.DISTRIBUTED);
        }
        donationRepository.save(donation);
        return QrScanResponse.builder().valid(true).message("QR verified. Medicine dispensed successfully.")
                .donationId(donation.getId()).requestId(medicineRequest.getId())
                .medicineName(donation.getMedicine().getMedicineName()).batchNumber(donation.getBatchNumber())
                .expiryDate(donation.getExpiryDate().toString()).quantity(requested).build();
    }

    /** Accepts either the raw token or the JSON payload printed in the QR code. */
    private String extractToken(String rawPayload) {
        if (rawPayload == null || rawPayload.isBlank()) {
            throw new IllegalArgumentException("Invalid or unknown donation QR code");
        }
        String trimmed = rawPayload.trim();
        if (!trimmed.startsWith("{")) {
            return trimmed;
        }
        try {
            JsonNode node = OBJECT_MAPPER.readTree(trimmed);
            String token = node.path("token").asText("");
            if (token.isBlank()) {
                throw new IllegalArgumentException("Invalid or unknown donation QR code");
            }
            return token;
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Invalid or unknown donation QR code");
        }
    }

    private void requireStaff(User user) {
        if (user.getRole().getRoleName() != RoleType.PHARMACY && user.getRole().getRoleName() != RoleType.ADMIN) {
            throw new IllegalStateException("Only pharmacy staff can create or scan donation QR codes");
        }
    }

    private String buildQrFileName(MedicineDonation donation) {
        String medicineName = donation.getMedicine().getMedicineName()
                .replaceAll("[^a-zA-Z0-9]+", "-")
                .replaceAll("(^-|-$)", "")
                .toLowerCase();
        LocalDate receivedDate = donation.getCreatedAt() != null
                ? donation.getCreatedAt().toLocalDate()
                : LocalDateTime.now().toLocalDate();
        return medicineName + "-" + receivedDate + ".svg";
    }

    private DonationQrResponse toResponse(MedicineDonation donation) {
        int distributed = donation.getDistributedQuantity() == null ? 0 : donation.getDistributedQuantity();
        return DonationQrResponse.builder().donationId(donation.getId()).qrCodeToken(donation.getQrCodeToken())
                .qrPayload(buildQrPayload(donation, distributed))
                .qrCodeFileName(donation.getQrCodeFileName())
                .medicineName(donation.getMedicine().getMedicineName()).batchNumber(donation.getBatchNumber())
                .expiryDate(donation.getExpiryDate()).quantity(donation.getQuantity())
                .remainingQuantity(donation.getQuantity() - distributed)
                .packagingPhotoUrl(donation.getPackagingPhotoUrl()).donorId(donation.getDonor().getId())
                .verificationStatus(donation.getStatus().name()).build();
    }

    /** QR content is built entirely from the donation submitted by the donor. */
    private String buildQrPayload(MedicineDonation donation, int distributed) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("token", donation.getQrCodeToken());
        payload.put("donationId", donation.getId());
        payload.put("donorId", donation.getDonor().getId());
        payload.put("donorName", donation.getDonor().getName());
        payload.put("donorPhone", donation.getDonor().getPhone());
        payload.put("pickupAddress", donation.getDonor().getAddress());
        payload.put("pickupCity", donation.getDonor().getCity());
        payload.put("pickupState", donation.getDonor().getState());
        payload.put("pickupPincode", donation.getDonor().getPincode());
        payload.put("medicineName", donation.getMedicine().getMedicineName());
        payload.put("batchNumber", donation.getBatchNumber());
        payload.put("expiryDate", donation.getExpiryDate() == null ? null : donation.getExpiryDate().toString());
        payload.put("quantity", donation.getQuantity());
        payload.put("remainingQuantity", donation.getQuantity() - distributed);
        payload.put("verificationStatus", donation.getStatus().name());
        try {
            return OBJECT_MAPPER.writeValueAsString(payload);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Unable to build the donation QR payload", ex);
        }
    }
}
