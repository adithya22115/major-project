package com.medicycle;

import com.medicycle.dto.request.DeliveryReceiptRejectionRequest;
import com.medicycle.dto.request.DeliveryReceiptRequest;
import com.medicycle.dto.request.DeliveryStatusUpdateRequest;
import com.medicycle.dto.request.VerificationRequest;
import com.medicycle.dto.response.DeliveryReceiptQrResponse;
import com.medicycle.dto.response.DeliveryReceiptResponse;
import com.medicycle.entity.Delivery;
import com.medicycle.entity.Inventory;
import com.medicycle.entity.Medicine;
import com.medicycle.entity.MedicineDonation;
import com.medicycle.entity.Role;
import com.medicycle.entity.User;
import com.medicycle.enums.DeliveryStatus;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.enums.VerificationResult;
import com.medicycle.repository.DeliveryRepository;
import com.medicycle.repository.InventoryRepository;
import com.medicycle.repository.MedicineDonationRepository;
import com.medicycle.repository.MedicineRepository;
import com.medicycle.repository.RoleRepository;
import com.medicycle.repository.UserRepository;
import com.medicycle.service.DeliveryService;
import com.medicycle.service.DonationService;
import com.medicycle.service.InventoryService;
import com.medicycle.service.MedicineService;
import com.medicycle.service.VerificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@DisplayName("Donation delivery receipt workflow")
class DeliveryReceiptWorkflowIntegrationTest {

    @Autowired private VerificationService verificationService;
    @Autowired private DeliveryService deliveryService;
    @Autowired private DonationService donationService;
    @Autowired private MedicineService medicineService;
    @Autowired private InventoryService inventoryService;
    @Autowired private DeliveryRepository deliveryRepository;
    @Autowired private MedicineDonationRepository donationRepository;
    @Autowired private MedicineRepository medicineRepository;
    @Autowired private InventoryRepository inventoryRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;

    private Role donorRole;
    private Role pharmacyRole;
    private Role partnerRole;

    @BeforeEach
    void setUp() {
        donorRole = roleRepository.findByRoleName(RoleType.DONOR).orElseThrow();
        pharmacyRole = roleRepository.findByRoleName(RoleType.PHARMACY).orElseThrow();
        partnerRole = roleRepository.findByRoleName(RoleType.DELIVERY_PARTNER).orElseThrow();
    }

    @Test
    @DisplayName("Accept -> assign -> pickup -> handover -> pharmacist receipt credits inventory once and creates one QR")
    void fullReceiptWorkflow() {
        User donor = createUser("Receipt Donor", donorRole, "5 Donor Lane", "Mumbai", "400001", "9111111111");
        User pharmacy = createPharmacy("Receipt Pharmacy");
        User otherPharmacy = createPharmacy("Other Pharmacy");
        User partner = createUser("Receipt Agent", partnerRole, "1 Agent Lane", "Pune", "411001", "9222222222");
        Medicine medicine = createMedicine("Receipt Medicine " + uniqueSuffix());
        MedicineDonation donation = createDonation(donor, medicine, 20, "BATCH-" + uniqueSuffix());

        // 1. Pharmacist accepts the donation -> one delivery job, no inventory change.
        verificationService.verifyDonation(donation.getId(), approveVerification(), pharmacy.getId());
        List<Delivery> deliveries = deliveryRepository.findByDonationIdOrderByCreatedAtDesc(donation.getId());
        assertEquals(1, deliveries.size(), "Acceptance must create exactly one delivery job");
        Delivery delivery = deliveries.get(0);
        assertEquals(DeliveryStatus.AVAILABLE, delivery.getStatus());
        assertEquals(pharmacy.getId(), delivery.getPharmacy().getId());
        assertTrue(inventoryRepository.findByMedicineId(medicine.getId()).isEmpty(),
                "Donation acceptance must not create inventory");

        // 2. Receipt is blocked before the agent hands the medicine over.
        DeliveryReceiptRequest receipt = new DeliveryReceiptRequest();
        receipt.setReceivedQuantity(20);
        assertThrows(IllegalStateException.class,
                () -> deliveryService.confirmReceipt(delivery.getId(), pharmacy.getId(), receipt));
        assertThrows(IllegalStateException.class,
                () -> deliveryService.getReceiptQr(delivery.getId(), pharmacy.getId()));

        // 3. Agent claims, collects and hands over.
        var claimed = deliveryService.acceptDelivery(delivery.getId(), partner.getId());
        assertEquals(DeliveryStatus.ASSIGNED, claimed.getStatus());
        assertEquals(partner.getId(), claimed.getAssignedPartnerId());
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.IN_TRANSIT));
        assertEquals(DeliveryStatus.IN_TRANSIT, deliveryRepository.findById(delivery.getId()).orElseThrow().getStatus());
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.DELIVERED));

        // 4. Only the destination pharmacy may confirm receipt.
        assertThrows(IllegalArgumentException.class,
                () -> deliveryService.confirmReceipt(delivery.getId(), otherPharmacy.getId(), receipt));

        DeliveryReceiptResponse result = deliveryService.confirmReceipt(delivery.getId(), pharmacy.getId(), receipt);
        assertEquals(20, result.getReceivedQuantity());
        assertEquals(20, result.getAvailableQuantity());
        assertNotNull(result.getInventoryQrToken());
        assertTrue(result.getInventoryQrFileName().startsWith("MediCycle_QR_"));
        assertTrue(result.getInventoryQrFileName().endsWith(".png"));

        Inventory inventory = inventoryRepository.findByMedicineId(medicine.getId()).orElseThrow();
        assertEquals(20, inventory.getAvailableQuantity());

        // 5. Repeated receipt is idempotent: no double credit, no new QR identity.
        DeliveryReceiptResponse repeated = deliveryService.confirmReceipt(delivery.getId(), pharmacy.getId(), receipt);
        assertEquals(result.getInventoryQrToken(), repeated.getInventoryQrToken());
        assertEquals(20, inventoryRepository.findByMedicineId(medicine.getId()).orElseThrow().getAvailableQuantity());

        // 6. QR data is available and carries no donor contact information.
        DeliveryReceiptQrResponse qr = deliveryService.getReceiptQr(delivery.getId(), pharmacy.getId());
        assertNotNull(qr.getQrPayload());
        assertTrue(qr.getQrPayload().contains(medicine.getMedicineName()));
        assertTrue(qr.getQrPayload().contains(result.getInventoryQrToken()));
        assertFalse(qr.getQrPayload().contains(donor.getPhone()), "QR must not contain donor phone");
        assertFalse(qr.getQrPayload().contains(donor.getAddress()), "QR must not contain donor address");
        assertThrows(IllegalArgumentException.class,
                () -> deliveryService.getReceiptQr(delivery.getId(), otherPharmacy.getId()),
                "Another pharmacy must not read this inventory QR");

        // 7. Received delivery no longer appears as awaiting receipt.
        assertTrue(deliveryService.getIncomingDeliveries(pharmacy.getId()).stream()
                .noneMatch(item -> item.getId().equals(delivery.getId())));
        assertTrue(deliveryService.getReceivedDeliveries(pharmacy.getId()).stream()
                .anyMatch(item -> item.getId().equals(delivery.getId())));
    }

    @Test
    void medicinePoolTracksPartialReceiptAndReservations() {
        User donor = createUser("Pool Donor", donorRole, "10 Donor Road", "Mumbai", "400001", "9111111121");
        User pharmacy = createPharmacy("Pool Pharmacy");
        pharmacy.setLatitude(18.52);
        pharmacy.setLongitude(73.85);
        userRepository.save(pharmacy);
        User partner = createUser("Pool Agent", partnerRole, "1 Agent Way", "Pune", "411001", "9222222223");
        Medicine medicine = createMedicine("Pool Medicine " + uniqueSuffix());
        MedicineDonation donation = createDonation(donor, medicine, 20, "PARTIAL");
        verificationService.verifyDonation(donation.getId(), approveVerification(), pharmacy.getId());
        Delivery delivery = deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(donation.getId()).orElseThrow();
        deliveryService.acceptDelivery(delivery.getId(), partner.getId());
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.IN_TRANSIT));
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.DELIVERED));
        assertEquals(0, medicineService.getMedicineById(medicine.getId()).getAvailableQuantity());
        assertTrue(donationService.getAvailableDonations(null, null).stream()
                .noneMatch(d -> d.getId().equals(donation.getId())));

        DeliveryReceiptRequest receipt = new DeliveryReceiptRequest();
        receipt.setReceivedQuantity(7);
        deliveryService.confirmReceipt(delivery.getId(), pharmacy.getId(), receipt);
        MedicineDonation pending = createDonation(donor, medicine, 12, "PENDING");
        verificationService.verifyDonation(pending.getId(), approveVerification(), pharmacy.getId());
        inventoryService.reserveQuantity(medicine, 5);

        var rows = donationService.getAvailableDonations("pune", "MH").stream()
                .filter(row -> row.getMedicineId().equals(medicine.getId())).toList();
        assertEquals(1, rows.size());
        assertEquals(donation.getId(), rows.get(0).getId());
        assertEquals(2, rows.get(0).getQuantity());
        assertNull(rows.get(0).getDonorPhone());
        assertEquals(2, medicineService.getMedicineById(medicine.getId()).getAvailableQuantity());
        var nearest = donationService.findNearestLocations(medicine.getId(), null, null, "Pune", "MH");
        assertTrue(nearest.isAvailableInCity());
        assertEquals(2, nearest.getNearestLocations().get(0).getAvailableQuantity());
        assertThrows(IllegalStateException.class, () -> inventoryService.reserveQuantity(medicine, 3));
        inventoryService.reserveQuantity(medicine, 2);
        assertTrue(donationService.getAvailableDonations(null, null).stream()
                .noneMatch(d -> d.getMedicineId().equals(medicine.getId())));
        inventoryService.releaseReservedQuantity(medicine, 2);
        assertEquals(2, medicineService.getMedicineById(medicine.getId()).getAvailableQuantity());
    }

    @Test
    void poolCountsSharedInventoryOnceAndExcludesExpiredBatches() {
        User donor = createUser("Batch Donor", donorRole, "5 Donor Way", "Mumbai", "400001", "9111111151");
        Medicine medicine = createMedicine("Batches " + uniqueSuffix());
        for (int i = 0; i < 3; i++) {
            MedicineDonation batch = createDonation(donor, medicine, 4, "BATCH-" + i);
            batch.setStatus(DonationStatus.APPROVED);
            batch.setExpiryDate(LocalDate.now().plusDays(i * 10L - 1));
            donationRepository.save(batch);
        }
        inventoryService.addAvailableQuantity(medicine, 12);
        assertEquals(8, medicineService.getMedicineById(medicine.getId()).getAvailableQuantity());
        inventoryService.reserveQuantity(medicine, 5);
        assertEquals(3, medicineService.getMedicineById(medicine.getId()).getAvailableQuantity());
        assertThrows(IllegalStateException.class, () -> inventoryService.reserveQuantity(medicine, 4));
        assertThrows(IllegalArgumentException.class, () -> inventoryService.reserveQuantity(medicine, 0));
    }

    @Test
    void onlyOneReservationCanTakeTheLastUnit() throws Exception {
        User donor = createUser("Stock Donor", donorRole, "6 Stock Way", "Mumbai", "400001", "9111111132");
        Medicine medicine = createMedicine("Final Unit " + uniqueSuffix());
        MedicineDonation donation = createDonation(donor, medicine, 1, "LAST");
        donation.setStatus(DonationStatus.APPROVED);
        donationRepository.save(donation);
        inventoryService.addAvailableQuantity(medicine, 1);

        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Boolean> reserve = () -> {
                start.await();
                try {
                    inventoryService.reserveQuantity(medicine, 1);
                    return true;
                } catch (IllegalStateException conflict) {
                    assertEquals("This medicine is out of stock.", conflict.getMessage());
                    return false;
                }
            };
            Future<Boolean> first = pool.submit(reserve);
            Future<Boolean> second = pool.submit(reserve);
            start.countDown();
            assertNotEquals(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
        }
        Inventory stock = inventoryRepository.findByMedicineId(medicine.getId()).orElseThrow();
        assertEquals(0, stock.getAvailableQuantity());
        assertEquals(1, stock.getReservedQuantity());
    }

    @Test
    @DisplayName("Rejecting the medicine at receipt never credits inventory")
    void rejectReceiptDoesNotCreditInventory() {
        User donor = createUser("Reject Donor", donorRole, "6 Donor Lane", "Mumbai", "400002", "9333333333");
        User pharmacy = createPharmacy("Reject Pharmacy");
        User partner = createUser("Reject Agent", partnerRole, "2 Agent Lane", "Pune", "411002", "9444444444");
        Medicine medicine = createMedicine("Reject Medicine " + uniqueSuffix());
        MedicineDonation donation = createDonation(donor, medicine, 10, "BATCH-" + uniqueSuffix());

        verificationService.verifyDonation(donation.getId(), approveVerification(), pharmacy.getId());
        Delivery delivery = deliveryRepository.findByDonationIdOrderByCreatedAtDesc(donation.getId()).get(0);
        deliveryService.acceptDelivery(delivery.getId(), partner.getId());
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.IN_TRANSIT));
        deliveryService.updateStatus(delivery.getId(), partner.getId(), statusRequest(DeliveryStatus.DELIVERED));

        DeliveryReceiptRejectionRequest rejection = new DeliveryReceiptRejectionRequest();
        rejection.setRemarks("Packaging torn on arrival");
        deliveryService.rejectReceipt(delivery.getId(), pharmacy.getId(), rejection);

        assertTrue(inventoryRepository.findByMedicineId(medicine.getId()).isEmpty(),
                "Rejected medicine must not enter inventory");
        assertEquals(DonationStatus.REJECTED, donationRepository.findById(donation.getId()).orElseThrow().getStatus());
        assertThrows(IllegalStateException.class,
                () -> deliveryService.getReceiptQr(delivery.getId(), pharmacy.getId()));
    }

    @Test
    @DisplayName("Only one delivery agent can claim the same available job")
    void concurrentClaimOnlyAssignsOnce() throws Exception {
        User donor = createUser("Claim Donor", donorRole, "7 Donor Lane", "Mumbai", "400003", "9555555555");
        User pharmacy = createPharmacy("Claim Pharmacy");
        User agentOne = createUser("Claim Agent One", partnerRole, "3 Agent Lane", "Pune", "411003", "9666666666");
        User agentTwo = createUser("Claim Agent Two", partnerRole, "4 Agent Lane", "Pune", "411004", "9777777777");
        Medicine medicine = createMedicine("Claim Medicine " + uniqueSuffix());
        MedicineDonation donation = createDonation(donor, medicine, 5, "BATCH-" + uniqueSuffix());
        verificationService.verifyDonation(donation.getId(), approveVerification(), pharmacy.getId());
        Delivery delivery = deliveryRepository.findFirstByDonationIdOrderByCreatedAtAsc(donation.getId()).orElseThrow();

        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Boolean> first = pool.submit(() -> claim(delivery.getId(), agentOne.getId(), start));
            Future<Boolean> second = pool.submit(() -> claim(delivery.getId(), agentTwo.getId(), start));
            start.countDown();

            int successes = (first.get(15, TimeUnit.SECONDS) ? 1 : 0) + (second.get(15, TimeUnit.SECONDS) ? 1 : 0);
            assertEquals(1, successes, "Exactly one agent must win the job");
        } finally {
            pool.shutdownNow();
        }

        Delivery assigned = deliveryRepository.findById(delivery.getId()).orElseThrow();
        assertEquals(DeliveryStatus.ASSIGNED, assigned.getStatus());
        assertNotNull(assigned.getAssignedPartner());
        assertEquals(1, deliveryRepository.findByDonationIdOrderByCreatedAtDesc(donation.getId()).size(),
                "Claiming must never duplicate the job");
    }

    private boolean claim(Long deliveryId, Long partnerId, CountDownLatch start) {
        try {
            start.await();
            deliveryService.acceptDelivery(deliveryId, partnerId);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    private User createUser(String name, Role role, String address, String city, String pincode, String phone) {
        String email = name.toLowerCase().replaceAll("[^a-z0-9]+", ".") + "." + uniqueSuffix() + "@medicycle.test";
        return userRepository.save(User.builder()
                .name(name)
                .email(email)
                .password("hashedpw")
                .phone(phone)
                .role(role)
                .address(address)
                .city(city)
                .state("MH")
                .pincode(pincode)
                .isVerified(true)
                .build());
    }

    private User createPharmacy(String name) {
        return createUser(name, pharmacyRole, "12 Pharmacy Road", "Pune", "411001", "9000000002");
    }

    private Medicine createMedicine(String name) {
        return medicineRepository.save(Medicine.builder()
                .medicineName(name)
                .manufacturer("Test Labs")
                .category("General")
                .dosage("500mg")
                .requiresPrescription(false)
                .build());
    }

    private MedicineDonation createDonation(User donor, Medicine medicine, int quantity, String batch) {
        return donationRepository.save(MedicineDonation.builder()
                .donor(donor)
                .medicine(medicine)
                .quantity(quantity)
                .distributedQuantity(0)
                .batchNumber(batch)
                .manufactureDate(LocalDate.now().minusMonths(2))
                .expiryDate(LocalDate.now().plusMonths(6))
                .status(DonationStatus.PENDING)
                .city(donor.getCity())
                .state(donor.getState())
                .pincode(donor.getPincode())
                .build());
    }

    private VerificationRequest approveVerification() {
        VerificationRequest request = new VerificationRequest();
        request.setResult(VerificationResult.APPROVED);
        request.setRemarks("Verified packaging and expiry");
        return request;
    }

    private DeliveryStatusUpdateRequest statusRequest(DeliveryStatus status) {
        DeliveryStatusUpdateRequest request = new DeliveryStatusUpdateRequest();
        request.setStatus(status);
        return request;
    }

    private String uniqueSuffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
