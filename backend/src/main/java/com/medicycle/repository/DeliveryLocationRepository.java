package com.medicycle.repository;

import com.medicycle.entity.DeliveryLocation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DeliveryLocationRepository extends JpaRepository<DeliveryLocation, Long> {
    List<DeliveryLocation> findByDeliveryIdOrderByCapturedAtDesc(Long deliveryId);
}
