package com.medicycle.service;

import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.response.DeliveryAvailabilityResponse;
import com.medicycle.dto.response.DeliveryResponse;
import com.medicycle.entity.Delivery;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DeliveryService {

    private final DeliveryRepository deliveryRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public Page<DeliveryAvailabilityResponse> getAvailableDeliveries(Pageable pageable) {
        return deliveryRepository.findByStatusOrderByCreatedAtAscIdAsc(DeliveryStatus.AVAILABLE, pageable)
                .map(this::toAvailabilityResponse);
    }

    @Transactional
    public DeliveryResponse acceptDelivery(Long deliveryId, Long partnerId) {
        User partner = getEligiblePartner(partnerId);
        Delivery current = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (partnerId.equals(current.getAssignedPartner() == null
                ? null : current.getAssignedPartner().getId())) {
            return toResponse(current);
        }
        if (current.getStatus() != DeliveryStatus.AVAILABLE || current.getAssignedPartner() != null) {
            throw new IllegalStateException("Delivery is no longer available");
        }

        int claimed = deliveryRepository.claimAvailable(deliveryId, partner);
        if (claimed != 1) {
            throw new IllegalStateException("Delivery is no longer available");
        }
        return toResponse(deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId)));
    }

    @Transactional(readOnly = true)
    public Page<DeliveryResponse> getAssignedDeliveries(Long partnerId, Pageable pageable) {
        getEligiblePartner(partnerId);
        return deliveryRepository.findByAssignedPartnerIdOrderByCreatedAtDescIdDesc(partnerId, pageable)
                .map(this::toResponse);
    }

    @Transactional
    public DeliveryResponse updateStatus(Long deliveryId, Long partnerId, DeliveryStatusUpdateRequest request) {
        getEligiblePartner(partnerId);
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getAssignedPartner() == null
                || !partnerId.equals(delivery.getAssignedPartner().getId())) {
            throw new IllegalArgumentException("Delivery is not assigned to this partner");
        }

        DeliveryStatus next = request.getStatus();
        if (delivery.getStatus() == DeliveryStatus.ASSIGNED && next == DeliveryStatus.IN_TRANSIT) {
            delivery.setPickedUpAt(LocalDateTime.now());
        } else if (delivery.getStatus() == DeliveryStatus.IN_TRANSIT && next == DeliveryStatus.DELIVERED) {
            delivery.setDeliveredAt(LocalDateTime.now());
        } else {
            throw new IllegalStateException("Invalid delivery status transition");
        }
        delivery.setStatus(next);
        return toResponse(deliveryRepository.save(delivery));
    }

    @Transactional
    public void notifyEligiblePartners(Long deliveryId) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));
        if (delivery.getStatus() != DeliveryStatus.AVAILABLE || delivery.getAssignedPartner() != null) {
            throw new IllegalStateException("Only available deliveries can notify partners");
        }

        List<User> partners = new java.util.ArrayList<>(userRepository.findByRole_RoleName(RoleType.PHARMACY));
        partners.addAll(userRepository.findByRole_RoleName(RoleType.DELIVERY_PARTNER));
        partners = partners.stream().filter(User::isVerified).toList();
        LocalDateTime notificationWindow = LocalDateTime.now().minusMinutes(1);
        for (User partner : partners) {
            notificationService.createNotificationIfAbsentRecently(
                    partner,
                    "Delivery available",
                    "A new delivery job is available. Refresh the delivery dashboard to review it.",
                    "DELIVERY_AVAILABLE",
                    notificationWindow);
        }
    }

    private User getEligiblePartner(Long partnerId) {
        User user = userRepository.findById(partnerId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery partner not found: " + partnerId));
        if (user.getRole() == null
                || (user.getRole().getRoleName() != RoleType.PHARMACY
                    && user.getRole().getRoleName() != RoleType.DELIVERY_PARTNER)
                || !user.isVerified()) {
            throw new IllegalArgumentException("Only verified pharmacy partners can access deliveries");
        }
        return user;
    }

    private DeliveryAvailabilityResponse toAvailabilityResponse(Delivery delivery) {
        return DeliveryAvailabilityResponse.builder()
                .id(delivery.getId())
                .deliveryType(delivery.getDeliveryType())
                .status(delivery.getStatus())
                .pickupCity(delivery.getPickupCity())
                .pickupState(delivery.getPickupState())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .createdAt(delivery.getCreatedAt())
                .build();
    }

    private DeliveryResponse toResponse(Delivery delivery) {
        return DeliveryResponse.builder()
                .id(delivery.getId())
                .deliveryType(delivery.getDeliveryType())
                .status(delivery.getStatus())
                .assignedPartnerId(delivery.getAssignedPartner() == null ? null : delivery.getAssignedPartner().getId())
                .donationId(delivery.getDonation() == null ? null : delivery.getDonation().getId())
                .medicineRequestId(delivery.getMedicineRequest() == null ? null : delivery.getMedicineRequest().getId())
                .pickupAddress(delivery.getPickupAddress())
                .pickupCity(delivery.getPickupCity())
                .pickupState(delivery.getPickupState())
                .pickupPincode(delivery.getPickupPincode())
                .destinationAddress(delivery.getDestinationAddress())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .destinationPincode(delivery.getDestinationPincode())
                .deliveryNotes(delivery.getDeliveryNotes())
                .proofOfDeliveryReference(delivery.getProofOfDeliveryReference())
                .createdAt(delivery.getCreatedAt())
                .updatedAt(delivery.getUpdatedAt())
                .pickedUpAt(delivery.getPickedUpAt())
                .deliveredAt(delivery.getDeliveredAt())
                .build();
    }
}
