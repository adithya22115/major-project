package com.medicycle.service;

import com.medicycle.dto.response.InventoryResponse;
import com.medicycle.dto.response.PagedResponse;
import com.medicycle.entity.Inventory;
import com.medicycle.entity.Medicine;
import com.medicycle.dto.request.InventoryAdjustmentRequest;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.MedicineRepository;
import com.medicycle.repository.InventoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;

@Service
@RequiredArgsConstructor
public class InventoryService {

    private final InventoryRepository inventoryRepository;
    private final MedicineRepository medicineRepository;
    private final MedicineAvailabilityService availabilityService;

    @Transactional(readOnly = true)
    public List<InventoryResponse> getAllInventory() {
        return inventoryRepository.findAll().stream()
                .map(DtoMapper::toInventoryResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PagedResponse<InventoryResponse> getInventoryPage(Pageable pageable) {
        Page<Inventory> page = inventoryRepository.findAllPage(pageable);
        return PagedResponse.<InventoryResponse>builder()
                .content(page.getContent().stream().map(DtoMapper::toInventoryResponse).toList())
                .page(page.getNumber()).size(page.getSize()).totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages()).last(page.isLast()).build();
    }

    private Inventory getOrCreateInventory(Medicine source) {
        // All inventory changes for a medicine must take the same lock, including the first receipt.
        Medicine medicine = medicineRepository.findByIdForUpdate(source.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medicine not found: " + source.getId()));
        return inventoryRepository.findByMedicine(medicine)
                .orElseGet(() -> inventoryRepository.save(Inventory.builder()
                        .medicine(medicine)
                        .availableQuantity(0)
                        .reservedQuantity(0)
                        .distributedQuantity(0)
                        .expiredQuantity(0)
                        .build()));
    }

    @Transactional
    public void addAvailableQuantity(Medicine medicine, int quantity) {
        Inventory inventory = getOrCreateInventory(medicine);
        inventory.setAvailableQuantity(inventory.getAvailableQuantity() + quantity);
        inventoryRepository.save(inventory);
    }

    /**
     * Inventory credit for pharmacist receipt confirmation. The medicine row is locked so two
     * receipts for the same medicine cannot lose an update, and a missing inventory record is
     * created once instead of racing on the unique medicine id.
     */
    @Transactional
    public int addReceivedQuantity(Medicine medicine, int quantity) {
        if (quantity <= 0) {
            throw new IllegalArgumentException("Received quantity must be greater than zero");
        }
        Inventory inventory = getOrCreateInventory(medicine);
        inventory.setAvailableQuantity(inventory.getAvailableQuantity() + quantity);
        inventoryRepository.save(inventory);
        return inventory.getAvailableQuantity();
    }

    @Transactional(readOnly = true)
    public int getAvailableQuantity(Medicine medicine) {
        return inventoryRepository.findByMedicineId(medicine.getId())
                .map(Inventory::getAvailableQuantity)
                .orElse(0);
    }

    @Transactional
    public void reserveQuantity(Medicine medicine, int quantity) {
        if (quantity < 1) {
            throw new IllegalArgumentException("Quantity must be at least 1");
        }
        Inventory inventory = getOrCreateInventory(medicine);
        int available = availabilityService.getRequestableQuantity(medicine.getId());
        if (available < quantity) {
            throw new IllegalStateException(available == 0
                    ? "This medicine is out of stock."
                    : "Only " + available + " available. Please update the quantity.");
        }
        inventory.setAvailableQuantity(inventory.getAvailableQuantity() - quantity);
        inventory.setReservedQuantity(inventory.getReservedQuantity() + quantity);
        inventoryRepository.save(inventory);
    }

    @Transactional
    public void releaseReservedQuantity(Medicine medicine, int quantity) {
        Inventory inventory = getOrCreateInventory(medicine);
        inventory.setReservedQuantity(Math.max(0, inventory.getReservedQuantity() - quantity));
        inventory.setAvailableQuantity(inventory.getAvailableQuantity() + quantity);
        inventoryRepository.save(inventory);
    }

    @Transactional
    public void completeDistribution(Medicine medicine, int quantity) {
        Inventory inventory = getOrCreateInventory(medicine);
        if (inventory.getReservedQuantity() < quantity) {
            throw new IllegalStateException("Insufficient reserved quantity for " + medicine.getMedicineName());
        }
        inventory.setReservedQuantity(inventory.getReservedQuantity() - quantity);
        inventory.setDistributedQuantity(inventory.getDistributedQuantity() + quantity);
        inventoryRepository.save(inventory);
    }

    @Transactional
    public InventoryResponse adjustAvailableQuantity(InventoryAdjustmentRequest request) {
        Medicine medicine = medicineRepository.findById(request.getMedicineId())
                .orElseThrow(() -> new ResourceNotFoundException("Medicine not found: " + request.getMedicineId()));
        Inventory inventory = getOrCreateInventory(medicine);
        int current = inventory.getAvailableQuantity();
        if (request.getType() == InventoryAdjustmentRequest.AdjustmentType.REMOVE
                && current < request.getQuantity()) {
            throw new IllegalStateException("Cannot remove more than the available quantity");
        }
        int delta = request.getType() == InventoryAdjustmentRequest.AdjustmentType.ADD
                ? request.getQuantity() : -request.getQuantity();
        inventory.setAvailableQuantity(current + delta);
        return DtoMapper.toInventoryResponse(inventoryRepository.save(inventory));
    }
}
