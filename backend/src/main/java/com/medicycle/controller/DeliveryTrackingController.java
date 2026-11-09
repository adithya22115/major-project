package com.medicycle.controller;

import com.medicycle.dto.response.DeliveryTrackingResponse;
import com.medicycle.security.UserPrincipal;
import com.medicycle.service.DeliveryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/deliveries")
@RequiredArgsConstructor
public class DeliveryTrackingController {

    private final DeliveryService deliveryService;

    @GetMapping("/tracking")
    @PreAuthorize("hasRole('RECIPIENT')")
    public ResponseEntity<java.util.List<DeliveryTrackingResponse>> getActiveTrackings(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getRecipientTrackings(principal.getId()));
    }

    @GetMapping("/{id}/tracking")
    @PreAuthorize("hasRole('RECIPIENT')")
    public ResponseEntity<DeliveryTrackingResponse> getTracking(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(deliveryService.getRecipientTracking(id, principal.getId()));
    }
}
