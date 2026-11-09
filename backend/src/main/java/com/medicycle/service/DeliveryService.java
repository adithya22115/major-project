package com.medicycle.service;

import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.request.DeliveryLocationUpdateRequest;
import com.medicycle.dto.response.DeliveryAvailabilityResponse;
import com.medicycle.dto.response.DeliveryLocationResponse;
import com.medicycle.dto.response.DeliveryResponse;
import com.medicycle.dto.response.DeliveryTrackingResponse;
import com.medicycle.entity.Delivery;
import com.medicycle.entity.DeliveryLocation;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.DeliveryLocationRepository;
import com.medicycle.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DeliveryService {

    private final DeliveryRepository deliveryRepository;
    private final DeliveryLocationRepository deliveryLocationRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    private static final int MAX_LOCATION_HISTORY = 20;
    private static final long LOCATION_STALE_MINUTES = 2;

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
        DeliveryResponse response = toResponse(deliveryRepository.save(delivery));
        auditService.log(delivery.getAssignedPartner(), "DELIVERY_STATUS_UPDATED", "Delivery", deliveryId);
        return response;
    }

    @Transactional
    public DeliveryResponse updateLocation(Long deliveryId, Long partnerId, DeliveryLocationUpdateRequest request) {
        User partner = getEligiblePartner(partnerId);
        if (request.getLatitude() == null || request.getLongitude() == null
                || !Double.isFinite(request.getLatitude()) || !Double.isFinite(request.getLongitude())
                || (request.getAccuracy() != null && !Double.isFinite(request.getAccuracy()))) {
            throw new IllegalArgumentException("Location coordinates must be finite values");
        }
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getAssignedPartner() == null
                || !partnerId.equals(delivery.getAssignedPartner().getId())) {
            throw new IllegalArgumentException("Delivery is not assigned to this partner");
        }
        if (delivery.getStatus() != DeliveryStatus.ASSIGNED
                && delivery.getStatus() != DeliveryStatus.IN_TRANSIT) {
            throw new IllegalStateException("Location updates are only allowed for active deliveries");
        }

        DeliveryLocation location = deliveryLocationRepository.save(DeliveryLocation.builder()
                .delivery(delivery)
                .partner(partner)
                .latitude(request.getLatitude())
                .longitude(request.getLongitude())
                .accuracy(request.getAccuracy())
                .capturedAt(LocalDateTime.now())
                .build());

        List<DeliveryLocation> history = deliveryLocationRepository
                .findByDeliveryIdOrderByCapturedAtDesc(deliveryId);
        if (history.size() > MAX_LOCATION_HISTORY) {
            deliveryLocationRepository.deleteAll(history.subList(MAX_LOCATION_HISTORY, history.size()));
        }
        auditService.log(partner, "DELIVERY_LOCATION_UPDATED", "Delivery", deliveryId);
        return toResponse(delivery);
    }

    @Transactional(readOnly = true)
    public DeliveryTrackingResponse getRecipientTracking(Long deliveryId, Long recipientId) {
        Delivery delivery = deliveryRepository.findById(deliveryId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery not found: " + deliveryId));

        if (delivery.getDeliveryType() != DeliveryType.PHARMACY_TO_RECIPIENT
                || delivery.getMedicineRequest() == null
                || delivery.getMedicineRequest().getRecipient() == null
                || !recipientId.equals(delivery.getMedicineRequest().getRecipient().getId())
                || (delivery.getStatus() != DeliveryStatus.ASSIGNED
                    && delivery.getStatus() != DeliveryStatus.IN_TRANSIT)) {
            throw new ResourceNotFoundException("Active delivery not found");
        }

        DeliveryLocationResponse location = latestLocation(deliveryId);
        return toTrackingResponse(delivery, location);
    }

    @Transactional(readOnly = true)
    public List<DeliveryTrackingResponse> getRecipientTrackings(Long recipientId) {
        return deliveryRepository
                .findByMedicineRequestRecipientIdAndStatusInOrderByCreatedAtDesc(
                        recipientId,
                        Set.of(DeliveryStatus.ASSIGNED, DeliveryStatus.IN_TRANSIT))
                .stream()
                .map(delivery -> toTrackingResponse(delivery, latestLocation(delivery.getId())))
                .toList();
    }

    private DeliveryTrackingResponse toTrackingResponse(
            Delivery delivery, DeliveryLocationResponse location) {
        return DeliveryTrackingResponse.builder()
                .deliveryId(delivery.getId())
                .status(delivery.getStatus())
                .medicineName(delivery.getMedicineRequest().getMedicine().getMedicineName())
                .quantity(delivery.getMedicineRequest().getRequestedQuantity())
                .destinationAddress(delivery.getDestinationAddress())
                .destinationCity(delivery.getDestinationCity())
                .destinationState(delivery.getDestinationState())
                .destinationPincode(delivery.getDestinationPincode())
                .partnerLocation(location)
                .lastUpdatedAt(location == null ? null : location.getCapturedAt())
                .build();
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
        String medicineName = delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                && delivery.getDonation() != null
                && delivery.getDonation().getMedicine() != null
                ? delivery.getDonation().getMedicine().getMedicineName()
                : delivery.getMedicineRequest() != null && delivery.getMedicineRequest().getMedicine() != null
                ? delivery.getMedicineRequest().getMedicine().getMedicineName()
                : null;
        Integer quantity = delivery.getDeliveryType() == DeliveryType.DONOR_TO_PHARMACY
                && delivery.getDonation() != null
                ? delivery.getDonation().getQuantity()
                : delivery.getMedicineRequest() == null ? null : delivery.getMedicineRequest().getRequestedQuantity();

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
                .pickupContactName(delivery.getPickupContactName())
                .pickupContactPhone(delivery.getPickupContactPhone())
                .destinationContactName(delivery.getDestinationContactName())
                .destinationContactPhone(delivery.getDestinationContactPhone())
                .medicineName(medicineName)
                .quantity(quantity)
                .currentLocation(latestLocation(delivery.getId()))
                .createdAt(delivery.getCreatedAt())
                .updatedAt(delivery.getUpdatedAt())
                .pickedUpAt(delivery.getPickedUpAt())
                .deliveredAt(delivery.getDeliveredAt())
                .build();
    }

    private DeliveryLocationResponse latestLocation(Long deliveryId) {
        return java.util.Optional.ofNullable(
                        deliveryLocationRepository.findByDeliveryIdOrderByCapturedAtDesc(deliveryId))
                .orElse(List.of()).stream()
                .findFirst()
                .map(location -> DeliveryLocationResponse.builder()
                        .latitude(location.getLatitude())
                        .longitude(location.getLongitude())
                        .accuracy(location.getAccuracy())
                        .capturedAt(location.getCapturedAt())
                        .stale(location.getCapturedAt().isBefore(LocalDateTime.now().minusMinutes(LOCATION_STALE_MINUTES)))
                        .build())
                .orElse(null);
    }
}
