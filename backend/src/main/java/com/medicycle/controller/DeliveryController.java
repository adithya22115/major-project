package com.medicycle.controller;

import com.medicycle.dto.request.DeliveryReceiptRejectionRequest;
import com.medicycle.dto.request.DeliveryReceiptRequest;
import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.request.DeliveryLocationUpdateRequest;
import com.medicycle.dto.response.DeliveryAvailabilityResponse;
import com.medicycle.dto.response.DeliveryReceiptQrResponse;
import com.medicycle.dto.response.DeliveryReceiptResponse;
import com.medicycle.dto.response.DeliveryResponse;
import com.medicycle.security.UserPrincipal;
import com.medicycle.service.DeliveryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/deliveries")
@RequiredArgsConstructor
@PreAuthorize("@userSecurity.isDeliveryPartner(authentication)")
public class DeliveryController {

    private static final int MAX_PAGE_SIZE = 50;

    private final DeliveryService deliveryService;

    @GetMapping("/available")
    public ResponseEntity<Page<DeliveryAvailabilityResponse>> getAvailable(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(deliveryService.getAvailableDeliveries(pageable(page, size)));
    }

    @PostMapping("/{id}/accept")
    public ResponseEntity<DeliveryResponse> accept(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.acceptDelivery(id, principal.getId()));
    }

    @GetMapping("/assigned")
    public ResponseEntity<Page<DeliveryResponse>> getAssigned(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getAssignedDeliveries(principal.getId(), pageable(page, size)));
    }

    /** Pharmacist queue: deliveries on the way to / waiting for this pharmacy. */
    @GetMapping("/incoming")
    @PreAuthorize("@userSecurity.isVerifiedPharmacy(authentication)")
    public ResponseEntity<List<DeliveryResponse>> getIncoming(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getIncomingDeliveries(principal.getId()));
    }

    /** Pharmacist history: deliveries already received into inventory. */
    @GetMapping("/received")
    @PreAuthorize("@userSecurity.isVerifiedPharmacy(authentication)")
    public ResponseEntity<List<DeliveryResponse>> getReceived(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getReceivedDeliveries(principal.getId()));
    }

    /** Pharmacist physically verifies the medicine and adds it to inventory exactly once. */
    @PostMapping("/{id}/receive")
    @PreAuthorize("@userSecurity.isVerifiedPharmacy(authentication)")
    public ResponseEntity<DeliveryReceiptResponse> confirmReceipt(
            @PathVariable Long id,
            @Valid @RequestBody DeliveryReceiptRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.confirmReceipt(id, principal.getId(), request));
    }

    /** Pharmacist rejects the physical medicine; inventory is never touched. */
    @PostMapping("/{id}/reject-receipt")
    @PreAuthorize("@userSecurity.isVerifiedPharmacy(authentication)")
    public ResponseEntity<DeliveryResponse> rejectReceipt(
            @PathVariable Long id,
            @Valid @RequestBody DeliveryReceiptRejectionRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.rejectReceipt(id, principal.getId(), request));
    }

    /** Authorized inventory QR data, available only after receipt confirmation. */
    @GetMapping("/{id}/receipt-qr")
    @PreAuthorize("@userSecurity.isVerifiedPharmacy(authentication)")
    public ResponseEntity<DeliveryReceiptQrResponse> getReceiptQr(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getReceiptQr(id, principal.getId()));
    }

    @PutMapping("/{id}/status")
    public ResponseEntity<DeliveryResponse> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody DeliveryStatusUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.updateStatus(id, principal.getId(), request));
    }

    @PutMapping("/{id}/location")
    public ResponseEntity<DeliveryResponse> updateLocation(
            @PathVariable Long id,
            @Valid @RequestBody DeliveryLocationUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.updateLocation(id, principal.getId(), request));
    }

    private Pageable pageable(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.ASC, "createdAt")
                .and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
