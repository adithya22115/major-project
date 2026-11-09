package com.medicycle.repository;

import com.medicycle.entity.Delivery;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DeliveryRepository extends JpaRepository<Delivery, Long> {

    Page<Delivery> findByStatusOrderByCreatedAtAscIdAsc(DeliveryStatus status, Pageable pageable);

    Page<Delivery> findByAssignedPartnerIdOrderByCreatedAtDescIdDesc(Long partnerId, Pageable pageable);

    List<Delivery> findByDonationIdOrderByCreatedAtDesc(Long donationId);

    List<Delivery> findByMedicineRequestIdOrderByCreatedAtDesc(Long medicineRequestId);

    List<Delivery> findByMedicineRequestRecipientIdAndStatusInOrderByCreatedAtDesc(
            Long recipientId, Collection<DeliveryStatus> statuses);

    boolean existsByDonationIdAndStatusIn(Long donationId, Collection<DeliveryStatus> statuses);

    boolean existsByMedicineRequestIdAndStatusIn(Long medicineRequestId, Collection<DeliveryStatus> statuses);

    Optional<Delivery> findByActiveSourceKey(String activeSourceKey);

    Optional<Delivery> findFirstByDonationIdOrderByCreatedAtAsc(Long donationId);

    Optional<Delivery> findFirstByMedicineRequestIdOrderByCreatedAtAsc(Long medicineRequestId);

    @Modifying
    @Transactional
    @Query("UPDATE Delivery d SET d.status = com.medicycle.enums.DeliveryStatus.CANCELLED, " +
            "d.activeSourceKey = NULL, d.updatedAt = CURRENT_TIMESTAMP " +
            "WHERE d.donation.expiryDate < :today " +
            "AND d.status = com.medicycle.enums.DeliveryStatus.AVAILABLE")
    int cancelExpiredDonationDeliveries(@Param("today") java.time.LocalDate today);

    @Modifying
    @Transactional
    @Query("UPDATE Delivery d SET d.assignedPartner = :partner, " +
            "d.status = com.medicycle.enums.DeliveryStatus.ASSIGNED, " +
            "d.updatedAt = CURRENT_TIMESTAMP " +
            "WHERE d.id = :deliveryId " +
            "AND d.status = com.medicycle.enums.DeliveryStatus.AVAILABLE " +
            "AND d.assignedPartner IS NULL")
    int claimAvailable(@Param("deliveryId") Long deliveryId, @Param("partner") User partner);
}
