package com.medicycle.service;

import com.medicycle.dto.request.DeliveryLocationUpdateRequest;
import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.response.DeliveryAvailabilityResponse;
import com.medicycle.dto.response.DeliveryResponse;
import com.medicycle.entity.Delivery;
import com.medicycle.entity.Role;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.RoleType;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.DeliveryLocationRepository;
import com.medicycle.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DeliveryServiceTest {

    @Mock
    private DeliveryRepository deliveryRepository;
    @Mock
    private DeliveryLocationRepository deliveryLocationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private AuditService auditService;
    @Mock
    private InventoryService inventoryService;

    private DeliveryService deliveryService;
    private User partner;

    @BeforeEach
    void setUp() {
        deliveryService = new DeliveryService(
                deliveryRepository, deliveryLocationRepository, userRepository, notificationService, auditService, inventoryService);
        partner = User.builder()
                .id(10L)
                .role(Role.builder().roleName(RoleType.PHARMACY).build())
                .isVerified(true)
                .build();
    }

    @Test
    void acceptDelivery_claimsOnlyWhenConditionalUpdateSucceeds() {
        Delivery available = Delivery.builder()
                .id(1L)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.AVAILABLE)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        Delivery assigned = Delivery.builder()
                .id(1L)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.ASSIGNED)
                .assignedPartner(partner)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();

        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(available), Optional.of(assigned));
        when(deliveryRepository.claimAvailable(1L, partner)).thenReturn(1);

        DeliveryResponse result = deliveryService.acceptDelivery(1L, 10L);

        assertEquals(DeliveryStatus.ASSIGNED, result.getStatus());
        assertEquals(10L, result.getAssignedPartnerId());
        verify(deliveryRepository).claimAvailable(1L, partner);
    }

    @Test
    void acceptDelivery_returnsConflictWhenAnotherPartnerWins() {
        Delivery available = Delivery.builder()
                .id(1L)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.AVAILABLE)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(available));
        when(deliveryRepository.claimAvailable(1L, partner)).thenReturn(0);

        assertThrows(IllegalStateException.class, () -> deliveryService.acceptDelivery(1L, 10L));
    }

    @Test
    void acceptDelivery_isIdempotentForWinningPartner() {
        Delivery assigned = Delivery.builder()
                .id(1L)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.ASSIGNED)
                .assignedPartner(partner)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(assigned));

        DeliveryResponse result = deliveryService.acceptDelivery(1L, 10L);

        assertEquals(DeliveryStatus.ASSIGNED, result.getStatus());
        verify(deliveryRepository, never()).claimAvailable(anyLong(), any(User.class));
    }

    @Test
    void updateStatus_rejectsAnotherPartnersDelivery() {
        User otherPartner = User.builder().id(99L).build();
        Delivery delivery = Delivery.builder()
                .id(1L)
                .status(DeliveryStatus.ASSIGNED)
                .assignedPartner(otherPartner)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        DeliveryStatusUpdateRequest request = new DeliveryStatusUpdateRequest();
        request.setStatus(DeliveryStatus.IN_TRANSIT);

        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(delivery));

        assertThrows(IllegalArgumentException.class,
                () -> deliveryService.updateStatus(1L, 10L, request));
    }

    @Test
    void unverifiedPartnerCannotListOrAccept() {
        partner.setVerified(false);
        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));

        assertThrows(IllegalArgumentException.class,
                () -> deliveryService.getAssignedDeliveries(10L, org.springframework.data.domain.PageRequest.of(0, 10)));
    }

    @Test
    void availableJobsCarryAddressesContactsAndRouteGuidance() {
        Delivery delivery = Delivery.builder()
                .id(7L)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .status(DeliveryStatus.AVAILABLE)
                .pickupAddress("5 Donor Lane")
                .pickupCity("Mumbai")
                .pickupContactName("Donor John")
                .pickupContactPhone("9000000001")
                .destinationAddress("12 Pharmacy Road")
                .destinationCity("Pune")
                .destinationContactName("City Pharmacy")
                .destinationContactPhone("9000000002")
                .createdAt(java.time.LocalDateTime.now())
                .build();
        when(deliveryRepository.findByStatusOrderByCreatedAtAscIdAsc(eq(DeliveryStatus.AVAILABLE), any()))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(delivery)));

        DeliveryAvailabilityResponse job = deliveryService
                .getAvailableDeliveries(org.springframework.data.domain.PageRequest.of(0, 10))
                .getContent().get(0);

        assertEquals("5 Donor Lane", job.getPickupAddress());
        assertEquals("9000000001", job.getPickupContactPhone());
        assertEquals("12 Pharmacy Road", job.getDestinationAddress());
        assertEquals("9000000002", job.getDestinationContactPhone());
        assertTrue(job.getRouteInstruction().contains("Reach the donor first"));
        assertTrue(job.getRouteInstruction().contains("5 Donor Lane"));
        assertTrue(job.getRouteInstruction().contains("12 Pharmacy Road"));
    }

    @Test
    void notificationDescribesPickupFirstThenDropWithPhoneNumbers() {
        Delivery delivery = Delivery.builder()
                .id(1L)
                .status(DeliveryStatus.AVAILABLE)
                .deliveryType(DeliveryType.PHARMACY_TO_RECIPIENT)
                .pickupAddress("12 Pharmacy Road")
                .pickupCity("Pune")
                .pickupContactName("City Pharmacy")
                .pickupContactPhone("9000000002")
                .destinationAddress("9 Recipient Street")
                .destinationCity("Nashik")
                .destinationContactName("Recipient Jane")
                .destinationContactPhone("9000000003")
                .build();
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(delivery));
        when(userRepository.findByRole_RoleName(RoleType.PHARMACY)).thenReturn(List.of(partner));

        deliveryService.notifyEligiblePartners(1L);

        verify(notificationService).createNotificationIfAbsentRecently(
                eq(partner),
                eq("Delivery available"),
                argThat(message -> message.contains("Reach the pharmacy first")
                        && message.contains("12 Pharmacy Road")
                        && message.contains("9000000002")
                        && message.contains("9 Recipient Street")
                        && message.contains("9000000003")),
                eq("DELIVERY_AVAILABLE"),
                any());
    }

    @Test
    void notifyEligiblePartnersNotifiesOnlyVerifiedPharmacies() {
        User unverified = User.builder()
                .id(11L)
                .role(Role.builder().roleName(RoleType.PHARMACY).build())
                .isVerified(false)
                .build();
        Delivery delivery = Delivery.builder()
                .id(1L)
                .status(DeliveryStatus.AVAILABLE)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(delivery));
        when(userRepository.findByRole_RoleName(RoleType.PHARMACY)).thenReturn(List.of(partner, unverified));

        deliveryService.notifyEligiblePartners(1L);

        verify(notificationService).createNotificationIfAbsentRecently(
                eq(partner), eq("Delivery available"), anyString(), eq("DELIVERY_AVAILABLE"), any());
        verify(notificationService, never()).createNotificationIfAbsentRecently(
                eq(unverified), anyString(), anyString(), anyString(), any());
    }

    @Test
    void updateLocation_persistsLocationForAssignedPartner() {
        Delivery delivery = Delivery.builder()
                .id(1L)
                .status(DeliveryStatus.ASSIGNED)
                .assignedPartner(partner)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        DeliveryLocationUpdateRequest request = new DeliveryLocationUpdateRequest();
        request.setLatitude(19.076);
        request.setLongitude(72.8777);
        request.setAccuracy(8.0);

        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(delivery));
        when(deliveryLocationRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(deliveryLocationRepository.findByDeliveryIdOrderByCapturedAtDesc(1L)).thenReturn(List.of());

        DeliveryResponse result = deliveryService.updateLocation(1L, 10L, request);

        assertEquals(1L, result.getId());
        verify(deliveryLocationRepository).save(any());
        verify(auditService).log(partner, "DELIVERY_LOCATION_UPDATED", "Delivery", 1L);
    }

    @Test
    void updateLocation_rejectsCompletedDelivery() {
        Delivery delivery = Delivery.builder()
                .id(1L)
                .status(DeliveryStatus.DELIVERED)
                .assignedPartner(partner)
                .deliveryType(DeliveryType.DONOR_TO_PHARMACY)
                .pickupAddress("Pickup")
                .destinationAddress("Destination")
                .build();
        DeliveryLocationUpdateRequest request = new DeliveryLocationUpdateRequest();
        request.setLatitude(19.076);
        request.setLongitude(72.8777);

        when(userRepository.findById(10L)).thenReturn(Optional.of(partner));
        when(deliveryRepository.findById(1L)).thenReturn(Optional.of(delivery));

        assertThrows(IllegalStateException.class,
                () -> deliveryService.updateLocation(1L, 10L, request));
        verifyNoInteractions(deliveryLocationRepository);
    }
}
