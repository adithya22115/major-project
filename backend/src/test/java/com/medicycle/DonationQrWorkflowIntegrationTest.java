package com.medicycle;

import com.medicycle.dto.request.DonationQrRequest;
import com.medicycle.dto.request.QrScanRequest;
import com.medicycle.dto.response.DonationQrResponse;
import com.medicycle.dto.response.MedicineRequestResponse;
import com.medicycle.dto.response.QrScanResponse;
import com.medicycle.entity.*;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.repository.*;
import com.medicycle.service.DonationQrService;
import com.medicycle.service.InventoryService;
import com.medicycle.service.MedicineRequestService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
public class DonationQrWorkflowIntegrationTest {

    @Autowired
    private DonationQrService donationQrService;

    @Autowired
    private MedicineRequestService medicineRequestService;

    @Autowired
    private InventoryService inventoryService;

    @Autowired
    private MedicineDonationRepository donationRepository;

    @Autowired
    private MedicineRequestRepository requestRepository;

    @Autowired
    private MedicineRepository medicineRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    private User donor;
    private User recipient;
    private User pharmacy;
    private Medicine medicine;

    @BeforeEach
    void setUp() {
        Role donorRole = roleRepository.findByRoleName(RoleType.DONOR).orElseThrow();
        Role recipientRole = roleRepository.findByRoleName(RoleType.RECIPIENT).orElseThrow();
        Role pharmacyRole = roleRepository.findByRoleName(RoleType.PHARMACY).orElseThrow();

        donor = userRepository.save(User.builder()
                .name("Test Donor")
                .email("e2e-donor@medicycle.org")
                .password("hashedpw")
                .phone("9876543210")
                .address("5 Donor Lane")
                .city("Mumbai")
                .state("MH")
                .pincode("400001")
                .role(donorRole)
                .isVerified(true)
                .build());

        recipient = userRepository.save(User.builder()
                .name("Test Recipient")
                .email("e2e-recipient@medicycle.org")
                .password("hashedpw")
                .phone("9876543211")
                .address("9 Recipient Street")
                .city("Nashik")
                .state("MH")
                .pincode("422001")
                .role(recipientRole)
                .isVerified(true)
                .build());

        pharmacy = userRepository.save(User.builder()
                .name("Test Pharmacy Partner")
                .email("e2e-pharmacy@medicycle.org")
                .password("hashedpw")
                .phone("9876543212")
                .address("12 Pharmacy Road")
                .city("Pune")
                .state("MH")
                .pincode("411001")
                .role(pharmacyRole)
                .isVerified(true)
                .build());

        medicine = medicineRepository.findAll().stream().findFirst().orElseGet(() ->
                medicineRepository.save(Medicine.builder()
                        .medicineName("Paracetamol 500mg")
                        .manufacturer("GSK")
                        .category("Analgesic")
                        .dosage("500mg")
                        .requiresPrescription(false)
                        .build())
        );
    }

    @Test
    @DisplayName("End-to-End Workflow: Verified Donation -> QR Generation -> Request Approval -> QR Scan Handoff -> Dispense")
    void testCompleteQrDonationWorkflowEndToEnd() {
        // Step 1 & 3: Approved medicine donation exists in system and inventory available is added
        LocalDate expiryDate = LocalDate.now().plusMonths(8);
        MedicineDonation donation = donationRepository.save(MedicineDonation.builder()
                .donor(donor)
                .medicine(medicine)
                .quantity(30)
                .distributedQuantity(0)
                .batchNumber("B-E2E-999")
                .expiryDate(expiryDate)
                .status(DonationStatus.APPROVED)
                .createdAt(LocalDateTime.now())
                .build());
        inventoryService.addAvailableQuantity(medicine, 30);

        assertNotNull(donation.getId());
        assertNull(donation.getQrCodeToken());

        // Step 4: Pharmacist uploads packaging photo and creates QR code
        DonationQrRequest qrRequest = new DonationQrRequest();
        qrRequest.setDonorId(donor.getId());
        qrRequest.setMedicineName(medicine.getMedicineName());
        qrRequest.setBatchNumber("B-E2E-999");
        qrRequest.setExpiryDate(expiryDate.toString());
        qrRequest.setQuantity(30);
        qrRequest.setPackagingPhotoUrl("/uploads/packaging_photo_e2e.jpg");
        qrRequest.setVerificationStatus("APPROVED");

        DonationQrResponse qrResponse = donationQrService.createQr(donation.getId(), qrRequest, pharmacy.getId());

        assertNotNull(qrResponse);
        assertNotNull(qrResponse.getQrCodeToken(), "QR code token must be generated");
        assertNotNull(qrResponse.getQrCodeFileName(), "QR code file name must be generated");
        assertEquals("/uploads/packaging_photo_e2e.jpg", qrResponse.getPackagingPhotoUrl());

        String generatedQrToken = qrResponse.getQrCodeToken();

        // Verify database state after QR generation
        MedicineDonation updatedDonation = donationRepository.findById(donation.getId()).orElseThrow();
        assertEquals(generatedQrToken, updatedDonation.getQrCodeToken());
        assertEquals(DonationStatus.APPROVED, updatedDonation.getStatus());

        // Step 5: Recipient creates a medicine request (reserving inventory), and Pharmacist approves it for QR pickup
        inventoryService.reserveQuantity(medicine, 15);
        MedicineRequest medicineRequest = requestRepository.save(MedicineRequest.builder()
                .recipient(recipient)
                .medicine(medicine)
                .requestedQuantity(15)
                .status(RequestStatus.PENDING)
                .createdAt(LocalDateTime.now())
                .build());

        MedicineRequestResponse approvedReqResponse = medicineRequestService.approveForQr(medicineRequest.getId(), pharmacy.getId());
        assertEquals(RequestStatus.APPROVED, approvedReqResponse.getStatus(), "Request must be approved for QR pickup");

        // Step 6: At handoff, pharmacist scans the donation QR code
        QrScanRequest scanRequest = new QrScanRequest();
        scanRequest.setQrCodeToken(generatedQrToken);
        scanRequest.setRequestId(medicineRequest.getId());

        QrScanResponse scanResponse = donationQrService.validateAndDispense(scanRequest, pharmacy.getId());

        // Step 7: Verify all post-dispense checks and state changes
        assertTrue(scanResponse.isValid(), "Scan verification must succeed");
        assertEquals(15, scanResponse.getQuantity());
        assertEquals(medicine.getMedicineName(), scanResponse.getMedicineName());

        // Check request status updated to COMPLETED
        MedicineRequest completedRequest = requestRepository.findById(medicineRequest.getId()).orElseThrow();
        assertEquals(RequestStatus.COMPLETED, completedRequest.getStatus(), "Medicine request must be COMPLETED");

        // Check donation remaining quantity updated
        MedicineDonation dispensedDonation = donationRepository.findById(donation.getId()).orElseThrow();
        assertEquals(15, dispensedDonation.getDistributedQuantity(), "15 units should be recorded as distributed");
        assertEquals(DonationStatus.APPROVED, dispensedDonation.getStatus(), "15 remaining units keep status APPROVED");

        // Dispense the remaining 15 units with a second request to test full transition to DISTRIBUTED
        inventoryService.reserveQuantity(medicine, 15);
        MedicineRequest secondRequest = requestRepository.save(MedicineRequest.builder()
                .recipient(recipient)
                .medicine(medicine)
                .requestedQuantity(15)
                .status(RequestStatus.PENDING)
                .createdAt(LocalDateTime.now())
                .build());

        medicineRequestService.approveForQr(secondRequest.getId(), pharmacy.getId());

        QrScanRequest secondScanRequest = new QrScanRequest();
        secondScanRequest.setQrCodeToken(generatedQrToken);
        secondScanRequest.setRequestId(secondRequest.getId());

        QrScanResponse secondScanResponse = donationQrService.validateAndDispense(secondScanRequest, pharmacy.getId());
        assertTrue(secondScanResponse.isValid());

        MedicineDonation fullyDispensedDonation = donationRepository.findById(donation.getId()).orElseThrow();
        assertEquals(30, fullyDispensedDonation.getDistributedQuantity());
        assertEquals(DonationStatus.DISTRIBUTED, fullyDispensedDonation.getStatus(),
                "Donation status must transition to DISTRIBUTED when remaining quantity reaches 0");
    }

    @Test
    @DisplayName("Scanning the donation QR at handoff approves a still-pending request and dispenses it")
    void testScanApprovesPendingRequest() {
        LocalDate expiryDate = LocalDate.now().plusMonths(8);
        MedicineDonation donation = donationRepository.save(MedicineDonation.builder()
                .donor(donor)
                .medicine(medicine)
                .quantity(10)
                .distributedQuantity(0)
                .batchNumber("B-E2E-PENDING")
                .expiryDate(expiryDate)
                .status(DonationStatus.APPROVED)
                .createdAt(LocalDateTime.now())
                .build());
        inventoryService.addAvailableQuantity(medicine, 10);

        DonationQrRequest qrRequest = new DonationQrRequest();
        qrRequest.setDonorId(donor.getId());
        qrRequest.setMedicineName(medicine.getMedicineName());
        qrRequest.setBatchNumber("B-E2E-PENDING");
        qrRequest.setExpiryDate(expiryDate.toString());
        qrRequest.setQuantity(10);
        qrRequest.setVerificationStatus("APPROVED");

        DonationQrResponse qrResponse = donationQrService.createQr(donation.getId(), qrRequest, pharmacy.getId());
        assertNotNull(qrResponse.getQrPayload(), "QR payload must be built from the donor's donation details");

        inventoryService.reserveQuantity(medicine, 4);
        MedicineRequest pendingRequest = requestRepository.save(MedicineRequest.builder()
                .recipient(recipient)
                .medicine(medicine)
                .requestedQuantity(4)
                .status(RequestStatus.PENDING)
                .createdAt(LocalDateTime.now())
                .build());

        QrScanRequest scanRequest = new QrScanRequest();
        scanRequest.setQrCodeToken(qrResponse.getQrPayload());
        scanRequest.setRequestId(pendingRequest.getId());

        QrScanResponse scanResponse = donationQrService.validateAndDispense(scanRequest, pharmacy.getId());

        assertTrue(scanResponse.isValid());
        assertEquals(RequestStatus.COMPLETED,
                requestRepository.findById(pendingRequest.getId()).orElseThrow().getStatus(),
                "Scanning the QR must approve and complete the pending request");
        assertEquals(4, donationRepository.findById(donation.getId()).orElseThrow().getDistributedQuantity());
    }
}
