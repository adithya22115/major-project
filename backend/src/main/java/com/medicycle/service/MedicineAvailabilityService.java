package com.medicycle.service;

import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.User;
import com.medicycle.repository.MedicineDonationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MedicineAvailabilityService {
    private final MedicineDonationRepository donationRepository;

    public record AvailableLot(MedicineDonation donation, User pharmacy, int quantity) {}

    public int getRequestableQuantity(Long medicineId) {
        return getAvailableLots(medicineId).stream().mapToInt(AvailableLot::quantity).sum();
    }

    public List<AvailableLot> getAvailableLots(Long medicineId) {
        // Reservations are per medicine. Apply them once, in expiry order, and never
        // count the same inventory balance in multiple batches or cities.
        Map<Long, Integer> reservations = new HashMap<>();
        Map<Long, Integer> available = new HashMap<>();
        List<AvailableLot> lots = new ArrayList<>();
        for (var row : donationRepository.findStockedDonations(medicineId, LocalDate.now())) {
            MedicineDonation donation = row.getDonation();
            Long id = donation.getMedicine().getId();
            int remaining = Math.max(0, row.getRemainingQuantity());
            int reserved = reservations.getOrDefault(id, row.getReservedQuantity());
            reservations.put(id, Math.max(0, reserved - remaining));
            int balance = available.getOrDefault(id, row.getAvailableQuantity());
            int quantity = Math.min(balance, remaining - reserved);
            if (quantity > 0) {
                lots.add(new AvailableLot(donation, row.getPharmacy(), quantity));
                available.put(id, balance - quantity);
            }
        }
        return lots;
    }
}
