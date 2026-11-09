package com.medicycle.service;

import com.medicycle.dto.request.DonationQrRequest;
import com.medicycle.dto.request.QrScanRequest;
import com.medicycle.dto.response.DonationQrResponse;
import com.medicycle.dto.response.QrScanResponse;
import com.medicycle.entity.*;
import com.medicycle.enums.DonationStatus;
import com.medicycle.enums.RequestStatus;
import com.medicycle.enums.RoleType;
import com.medicycle.exception.ResourceNotFoundException;
import com.medicycle.repository.MedicineDonationRepository;
import com.medicycle.repository.MedicineRequestRepository;
import com.medicycle.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DonationQrServiceTest {

    @Mock
    private MedicineDonationRepository donationRepository;

    @Mock
    private MedicineRequestRepository requestRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private MedicineRequestService requestService;

    @Mock
    private AuditService auditService;

    @InjectMocks
    private DonationQrService donationQrService;

    private User pharmacyUser;
    private User adminUser;
    private User donorUser;
    private User recipientUser;
    private Medicine medicine;
    private MedicineDonation approvedDonation;
    private DonationQrRequest validQrRequest;

    @BeforeEach
    void setUp() {
        Role pharmacyRole = Role.builder().id(1L).roleName(RoleType.PHARMACY).build();
        pharmacyUser = User.builder().id(10L).name("City Pharmacy").role(pharmacyRole).build();

        Role adminRole = Role.builder().id(2L).roleName(RoleType.ADMIN).build();
        adminUser = User.builder().id(11L).name("Admin User").role(adminRole).build();

        Role donorRole = Role.builder().id(3L).roleName(RoleType.DONOR).build();
        donorUser = User.builder().id(20L).name("Donor John").role(donorRole).build();

        Role recipientRole = Role.builder().id(4L).roleName(RoleType.RECIPIENT).build();
        recipientUser = User.builder().id(30L).name("Recipient Jane").role(recipientRole).build();

        medicine = Medicine.builder()
                .id(100L)
                .medicineName("Amoxicillin 500mg")
                .manufacturer("Pfizer")
                .category("Antibiotics")
                .requiresPrescription(true)
                .build();

        approvedDonation = MedicineDonation.builder()
                .id(1L)
                .donor(donorUser)
                .medicine(medicine)
                .quantity(50)
                .distributedQuantity(0)
                .batchNumber("BATCH-AMX-2026")
                .expiryDate(LocalDate.now().plusMonths(6))
                .status(DonationStatus.APPROVED)
                .createdAt(LocalDateTime.now())
                .build();

        validQrRequest = new DonationQrRequest();
        validQrRequest.setDonorId(20L);
        validQrRequest.setMedicineName("Amoxicillin 500mg");
        validQrRequest.setBatchNumber("BATCH-AMX-2026");
        validQrRequest.setExpiryDate(approvedDonation.getExpiryDate().toString());
        validQrRequest.setQuantity(50);
        validQrRequest.setPackagingPhotoUrl("/uploads/packaging.jpg");
        validQrRequest.setVerificationStatus("APPROVED");
    }

    @Nested
    @DisplayName("Create QR Tests")
    class CreateQrTests {

        @Test
        @DisplayName("Should successfully create QR code when verified by pharmacy staff")
        void createQr_Success_PharmacyStaff() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            DonationQrResponse response = donationQrService.createQr(1L, validQrRequest, 10L);

            assertNotNull(response);
            assertEquals(1L, response.getDonationId());
            assertNotNull(response.getQrCodeToken());
            assertTrue(response.getQrCodeFileName().startsWith("amoxicillin-500mg-"));
            assertEquals("APPROVED", response.getVerificationStatus());
            assertEquals("/uploads/packaging.jpg", response.getPackagingPhotoUrl());
            assertEquals(50, response.getRemainingQuantity());

            verify(donationRepository).save(approvedDonation);
            verify(auditService).log(eq(pharmacyUser), eq("DONATION_QR_CREATED"), eq("MedicineDonation"), eq(1L));
        }

        @Test
        @DisplayName("Should successfully create QR code when verified by admin")
        void createQr_Success_Admin() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(11L)).thenReturn(Optional.of(adminUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            DonationQrResponse response = donationQrService.createQr(1L, validQrRequest, 11L);

            assertNotNull(response);
            assertNotNull(response.getQrCodeToken());
            verify(auditService).log(eq(adminUser), eq("DONATION_QR_CREATED"), eq("MedicineDonation"), eq(1L));
        }

        @Test
        @DisplayName("Should throw ResourceNotFoundException when donation not found")
        void createQr_DonationNotFound() {
            when(donationRepository.findById(999L)).thenReturn(Optional.empty());

            assertThrows(ResourceNotFoundException.class, () ->
                    donationQrService.createQr(999L, validQrRequest, 10L));
        }

        @Test
        @DisplayName("Should throw ResourceNotFoundException when actor user not found")
        void createQr_ActorNotFound() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(999L)).thenReturn(Optional.empty());

            assertThrows(ResourceNotFoundException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 999L));
        }

        @Test
        @DisplayName("Should reject non-staff users from creating QR code")
        void createQr_NonStaffUser_ThrowsException() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(20L)).thenReturn(Optional.of(donorUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 20L));
            assertTrue(ex.getMessage().contains("Only pharmacy staff"));
        }

        @Test
        @DisplayName("Should reject unapproved donation for QR code creation")
        void createQr_UnapprovedDonation_ThrowsException() {
            approvedDonation.setStatus(DonationStatus.PENDING);
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 10L));
            assertTrue(ex.getMessage().contains("approved donation"));
        }

        @Test
        @DisplayName("Should reject mismatched medicine details")
        void createQr_MismatchedDetails_ThrowsException() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            validQrRequest.setMedicineName("Different Medicine");

            IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 10L));
            assertTrue(ex.getMessage().contains("do not match"));
        }

        @Test
        @DisplayName("Should reject mismatched batch number")
        void createQr_MismatchedBatch_ThrowsException() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            validQrRequest.setBatchNumber("WRONG-BATCH");

            assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 10L));
        }

        @Test
        @DisplayName("Should reject mismatched expiry date")
        void createQr_MismatchedExpiry_ThrowsException() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            validQrRequest.setExpiryDate(LocalDate.now().plusYears(5).toString());

            assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 10L));
        }

        @Test
        @DisplayName("Should build the QR from donor data without requiring a packaging photo")
        void createQr_WithoutPackagingPhoto_UsesDonorData() {
            validQrRequest.setPackagingPhotoUrl(null);
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            DonationQrResponse response = donationQrService.createQr(1L, validQrRequest, 10L);

            assertNotNull(response.getQrCodeToken());
            assertNull(response.getPackagingPhotoUrl());
            String payload = response.getQrPayload();
            assertNotNull(payload);
            assertTrue(payload.contains("\"token\":\"" + response.getQrCodeToken() + "\""));
            assertTrue(payload.contains("\"donationId\":1"));
            assertTrue(payload.contains("\"donorId\":20"));
            assertTrue(payload.contains("\"medicineName\":\"Amoxicillin 500mg\""));
            assertTrue(payload.contains("\"batchNumber\":\"BATCH-AMX-2026\""));
        }

        @Test
        @DisplayName("Should allow a donation without a batch number")
        void createQr_NoBatchNumber_Succeeds() {
            approvedDonation.setBatchNumber(null);
            validQrRequest.setBatchNumber(null);
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            DonationQrResponse response = donationQrService.createQr(1L, validQrRequest, 10L);

            assertNotNull(response.getQrCodeToken());
        }

        @Test
        @DisplayName("Should reject requested quantity greater than donation quantity")
        void createQr_QuantityExceeded_ThrowsException() {
            when(donationRepository.findById(1L)).thenReturn(Optional.of(approvedDonation));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            validQrRequest.setQuantity(100); // donation only has 50

            assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.createQr(1L, validQrRequest, 10L));
        }
    }

    @Nested
    @DisplayName("Validate and Dispense (QR Scan) Tests")
    class ValidateAndDispenseTests {

        private MedicineRequest approvedRequest;
        private QrScanRequest scanRequest;

        @Test
        @DisplayName("Should reject a JSON payload that carries no token")
        void validateAndDispense_JsonPayloadWithoutToken_ThrowsException() {
            scanRequest.setQrCodeToken("{\"medicineName\":\"Amoxicillin 500mg\"}");

            assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
        }

        @BeforeEach
        void setUpScan() {
            approvedDonation.setQrCodeToken("valid-qr-token-uuid-1234");
            approvedDonation.setQrCodeFileName("amoxicillin-500mg.svg");

            approvedRequest = MedicineRequest.builder()
                    .id(50L)
                    .recipient(recipientUser)
                    .medicine(medicine)
                    .requestedQuantity(10)
                    .status(RequestStatus.APPROVED)
                    .build();

            scanRequest = new QrScanRequest();
            scanRequest.setQrCodeToken("valid-qr-token-uuid-1234");
            scanRequest.setRequestId(50L);
        }

        @Test
        @DisplayName("Should successfully validate QR and dispense medicine for valid request")
        void validateAndDispense_Success() {
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            QrScanResponse response = donationQrService.validateAndDispense(scanRequest, 10L);

            assertTrue(response.isValid());
            assertEquals("QR verified. Medicine dispensed successfully.", response.getMessage());
            assertEquals(1L, response.getDonationId());
            assertEquals(50L, response.getRequestId());
            assertEquals("Amoxicillin 500mg", response.getMedicineName());
            assertEquals(10, response.getQuantity());

            assertEquals(10, approvedDonation.getDistributedQuantity());
            assertEquals(DonationStatus.APPROVED, approvedDonation.getStatus()); // 40 remaining, still APPROVED

            verify(requestService).completeApprovedRequest(approvedRequest, 10L);
            verify(donationRepository).save(approvedDonation);
        }

        @Test
        @DisplayName("Should transition donation status to DISTRIBUTED when remaining quantity reaches 0")
        void validateAndDispense_FullyDistributed() {
            approvedRequest.setRequestedQuantity(50); // request matches full remaining quantity
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            QrScanResponse response = donationQrService.validateAndDispense(scanRequest, 10L);

            assertTrue(response.isValid());
            assertEquals(50, approvedDonation.getDistributedQuantity());
            assertEquals(DonationStatus.DISTRIBUTED, approvedDonation.getStatus());
        }

        @Test
        @DisplayName("Should reject unknown or invalid QR code token")
        void validateAndDispense_UnknownToken_ThrowsException() {
            when(donationRepository.findByQrCodeToken("invalid-token")).thenReturn(Optional.empty());
            scanRequest.setQrCodeToken("invalid-token");

            IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("Invalid or unknown"));
        }

        @Test
        @DisplayName("Should reject when medicine request is not found")
        void validateAndDispense_RequestNotFound() {
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(999L)).thenReturn(Optional.empty());
            scanRequest.setRequestId(999L);

            assertThrows(ResourceNotFoundException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
        }

        @Test
        @DisplayName("Should reject non-staff users from scanning QR")
        void validateAndDispense_NonStaff_ThrowsException() {
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(30L)).thenReturn(Optional.of(recipientUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 30L));
            assertTrue(ex.getMessage().contains("Only pharmacy staff"));
        }

        @Test
        @DisplayName("Should reject donation that is not in APPROVED status")
        void validateAndDispense_DonationNotApproved_ThrowsException() {
            approvedDonation.setStatus(DonationStatus.DISTRIBUTED);
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("not approved for distribution"));
        }

        @Test
        @DisplayName("Should approve a pending request when the donation QR is scanned at handoff")
        void validateAndDispense_PendingRequest_ApprovesAndDispenses() {
            approvedRequest.setStatus(RequestStatus.PENDING);
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            QrScanResponse response = donationQrService.validateAndDispense(scanRequest, 10L);

            assertTrue(response.isValid());
            verify(requestService).approveForQr(50L, 10L, false);
            verify(requestService).completeApprovedRequest(approvedRequest, 10L);
            assertEquals(10, approvedDonation.getDistributedQuantity());
        }

        @Test
        @DisplayName("Should reject a request that is already completed or rejected")
        void validateAndDispense_RequestCompleted_ThrowsException() {
            approvedRequest.setStatus(RequestStatus.COMPLETED);
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("recipient request must be approved"));
        }

        @Test
        @DisplayName("Should accept the JSON QR payload built from donor data")
        void validateAndDispense_JsonPayload_ExtractsToken() {
            scanRequest.setQrCodeToken("{\"token\":\"valid-qr-token-uuid-1234\",\"medicineName\":\"Amoxicillin 500mg\"}");
            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));
            when(donationRepository.save(any(MedicineDonation.class))).thenAnswer(invocation -> invocation.getArgument(0));

            QrScanResponse response = donationQrService.validateAndDispense(scanRequest, 10L);

            assertTrue(response.isValid());
            verify(requestService).completeApprovedRequest(approvedRequest, 10L);
        }

        @Test
        @DisplayName("Should reject when QR donation medicine does not match request medicine")
        void validateAndDispense_MedicineMismatch_ThrowsException() {
            Medicine otherMedicine = Medicine.builder()
                    .id(101L)
                    .medicineName("Paracetamol 500mg")
                    .build();
            approvedRequest.setMedicine(otherMedicine);

            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("does not match this request"));
        }

        @Test
        @DisplayName("Should reject when donation medicine has expired")
        void validateAndDispense_ExpiredMedicine_ThrowsException() {
            approvedDonation.setExpiryDate(LocalDate.now().minusDays(1)); // expired yesterday

            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("does not match this request"));
        }

        @Test
        @DisplayName("Should reject when remaining donation quantity is less than requested")
        void validateAndDispense_InsufficientQuantity_ThrowsException() {
            approvedDonation.setQuantity(10);
            approvedDonation.setDistributedQuantity(8); // only 2 remaining
            approvedRequest.setRequestedQuantity(5); // requesting 5

            when(donationRepository.findByQrCodeToken("valid-qr-token-uuid-1234"))
                    .thenReturn(Optional.of(approvedDonation));
            when(requestRepository.findById(50L)).thenReturn(Optional.of(approvedRequest));
            when(userRepository.findById(10L)).thenReturn(Optional.of(pharmacyUser));

            IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                    donationQrService.validateAndDispense(scanRequest, 10L));
            assertTrue(ex.getMessage().contains("does not match this request"));
        }
    }
}
