package com.medicycle.entity;

import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DeliveryType;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Check;

import java.time.LocalDateTime;

/**
 * Persistence foundation for the two supported delivery flows.
 *
 * Address fields are intentional snapshots: user and pharmacy profile addresses
 * may change after a delivery is created, while the logistics record must
 * remain
 * auditable and actionable.
 */
@Entity
@Table(name = "deliveries", indexes = {
        @Index(name = "idx_delivery_status_created", columnList = "status, created_at"),
        @Index(name = "idx_delivery_partner_status", columnList = "assigned_partner_id, status"),
        @Index(name = "idx_delivery_donation", columnList = "donation_id"),
        @Index(name = "idx_delivery_request", columnList = "medicine_request_id")
}, uniqueConstraints = {
        @UniqueConstraint(name = "uk_delivery_active_source", columnNames = "active_source_key")
})
@Check(name = "ck_delivery_source_by_type", constraints = "((" +
        "delivery_type = 'DONOR_TO_PHARMACY' AND donation_id IS NOT NULL AND medicine_request_id IS NULL" +
        ") OR (" +
        "delivery_type = 'PHARMACY_TO_RECIPIENT' AND donation_id IS NULL AND medicine_request_id IS NOT NULL" +
        "))")
@Check(name = "ck_delivery_addresses_not_blank", constraints = "TRIM(pickup_address) <> '' AND TRIM(destination_address) <> ''")
@Check(name = "ck_delivery_completion_timestamp", constraints = "((status = 'DELIVERED' AND delivered_at IS NOT NULL) OR "
        +
        "(status <> 'DELIVERED' AND delivered_at IS NULL))")
@Check(name = "ck_delivery_transit_timestamps", constraints = "((status IN ('IN_TRANSIT', 'DELIVERED') AND picked_up_at IS NOT NULL) OR "
        +
        "(status IN ('AVAILABLE', 'ASSIGNED', 'CANCELLED') AND picked_up_at IS NULL))")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Delivery {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_type", nullable = false, length = 32)
    private DeliveryType deliveryType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @Builder.Default
    private DeliveryStatus status = DeliveryStatus.AVAILABLE;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "assigned_partner_id")
    private User assignedPartner;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "donation_id")
    private MedicineDonation donation;

    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "medicine_request_id")
    private MedicineRequest medicineRequest;

    /**
     * Destination pharmacy that must physically verify and receive the donation.
     */
    @ManyToOne(fetch = FetchType.LAZY, optional = true)
    @JoinColumn(name = "pharmacy_id")
    private User pharmacy;

    @Column(name = "pickup_address", nullable = false, length = 500)
    private String pickupAddress;

    @Column(name = "pickup_city", length = 100)
    private String pickupCity;

    @Column(name = "pickup_state", length = 100)
    private String pickupState;

    @Column(name = "pickup_pincode", length = 20)
    private String pickupPincode;

    @Column(name = "destination_address", nullable = false, length = 500)
    private String destinationAddress;

    @Column(name = "destination_city", length = 100)
    private String destinationCity;

    @Column(name = "destination_state", length = 100)
    private String destinationState;

    @Column(name = "destination_pincode", length = 20)
    private String destinationPincode;

    @Column(name = "pickup_contact_name", length = 200)
    private String pickupContactName;

    @Column(name = "pickup_contact_phone", length = 40)
    private String pickupContactPhone;

    @Column(name = "destination_contact_name", length = 200)
    private String destinationContactName;

    @Column(name = "destination_contact_phone", length = 40)
    private String destinationContactPhone;

    @Column(name = "delivery_notes", length = 2000)
    private String deliveryNotes;

    @Column(name = "proof_of_delivery_reference", length = 500)
    private String proofOfDeliveryReference;

    private LocalDateTime receiptConfirmedAt;
    private Integer receivedQuantity;

    @Column(name = "inventory_qr_token", length = 64)
    private String inventoryQrToken;

    @Column(name = "inventory_qr_file_name", length = 255)
    private String inventoryQrFileName;

    @Column(name = "receipt_rejected", columnDefinition = "boolean default false")
    @Builder.Default
    private Boolean receiptRejected = false;

    @Column(name = "receipt_remarks", length = 1000)
    private String receiptRemarks;

    @Column(name = "active_source_key", length = 32)
    private String activeSourceKey;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    private LocalDateTime pickedUpAt;
    private LocalDateTime deliveredAt;

    @PrePersist
    protected void onCreate() {
        if (status == null) {
            status = DeliveryStatus.AVAILABLE;
        } else if (status != DeliveryStatus.AVAILABLE) {
            throw new IllegalStateException("New deliveries must start in AVAILABLE status");
        }
        validateAndPrepare(true);
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        validateAndPrepare(false);
        updatedAt = LocalDateTime.now();
    }

    private void validateAndPrepare(boolean creating) {
        if (deliveryType == null) {
            throw new IllegalStateException("Delivery type is required");
        }
        if (status == null) {
            throw new IllegalStateException("Delivery status is required");
        }
        if (isBlank(pickupAddress) || isBlank(destinationAddress)) {
            throw new IllegalStateException("Pickup and destination addresses are required");
        }

        boolean hasDonation = donation != null;
        boolean hasRequest = medicineRequest != null;
        boolean donorToPharmacy = deliveryType == DeliveryType.DONOR_TO_PHARMACY;
        if (donorToPharmacy != hasDonation || donorToPharmacy == hasRequest) {
            throw new IllegalStateException("Delivery source does not match delivery type");
        }
        if (donorToPharmacy && donation.getStatus() != DonationStatus.APPROVED
                && !Boolean.TRUE.equals(receiptRejected)) {
            throw new IllegalStateException("Donor-to-pharmacy deliveries require an approved donation");
        }
        // Dispensing can complete a request while its delivery is still in progress.
        if (!donorToPharmacy && medicineRequest.getStatus() != RequestStatus.APPROVED
                && (creating || medicineRequest.getStatus() != RequestStatus.COMPLETED)) {
            throw new IllegalStateException("Pharmacy-to-recipient deliveries require an approved medicine request");
        }

        if (status == DeliveryStatus.DELIVERED) {
            if (deliveredAt == null || pickedUpAt == null) {
                throw new IllegalStateException("Delivered deliveries require pickup and delivery timestamps");
            }
        } else if (deliveredAt != null) {
            throw new IllegalStateException("Only delivered deliveries may have a delivery timestamp");
        }

        if ((status == DeliveryStatus.IN_TRANSIT) && pickedUpAt == null) {
            throw new IllegalStateException("In-transit deliveries require a pickup timestamp");
        }
        if ((status == DeliveryStatus.AVAILABLE || status == DeliveryStatus.ASSIGNED
                || status == DeliveryStatus.CANCELLED) && pickedUpAt != null) {
            throw new IllegalStateException("This delivery status cannot have a pickup timestamp");
        }

        activeSourceKey = isActiveStatus()
                ? (donorToPharmacy ? "D:" + donation.getId() : "R:" + medicineRequest.getId())
                : null;
    }

    private boolean isActiveStatus() {
        return status == DeliveryStatus.AVAILABLE
                || status == DeliveryStatus.ASSIGNED
                || status == DeliveryStatus.IN_TRANSIT;
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
