package com.medicycle.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medicycle.dto.request.ImageVerificationRequest;
import com.medicycle.dto.response.ImageVerificationResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.*;

class MedicineImageAnalysisServiceTest {

    private MedicineImageAnalysisService service;

    @BeforeEach
    void setUp() {
        service = new MedicineImageAnalysisService(
                "",
                "http://127.0.0.1:1",
                "test-model",
                256,
                1,
                5 * 1024 * 1024,
                true,
                0.60,
                0.85,
                new ObjectMapper());
    }

    @Test
    void missingProviderFallsBackToManualEntryWithoutBlocking() {
        MockMultipartFile image = new MockMultipartFile(
                "image", "medicine.jpg", "image/jpeg",
                new byte[]{(byte) 0xff, (byte) 0xd8, (byte) 0xff, 0x00});
        ImageVerificationRequest request = new ImageVerificationRequest();
        request.setMedicineName("Paracetamol");
        request.setDosage("500 mg");

        ImageVerificationResponse result = service.analyze(image, request);

        assertFalse(result.isAnalysisAvailable());
        assertEquals("MANUAL_VERIFICATION", result.getDecision());
        assertEquals("Paracetamol", result.getMedicineName());
        assertEquals("500 mg", result.getDosage());
        assertFalse(result.isExpiryExpired());
    }

    @Test
    void rejectsFilesThatAreNotRealImages() {
        MockMultipartFile file = new MockMultipartFile(
                "image", "payload.exe", "image/jpeg", "not-an-image".getBytes());

        IllegalArgumentException error = assertThrows(
                IllegalArgumentException.class,
                () -> service.analyze(file, new ImageVerificationRequest()));

        assertTrue(error.getMessage().contains("supported image"));
    }

    @Test
    void rejectsOversizedImagesBeforeProviderCall() {
        MedicineImageAnalysisService limited = new MedicineImageAnalysisService(
                "",
                "http://127.0.0.1:1",
                "test-model",
                256,
                1,
                2,
                true,
                0.60,
                0.85,
                new ObjectMapper());
        MockMultipartFile image = new MockMultipartFile(
                "image", "medicine.jpg", "image/jpeg",
                new byte[]{(byte) 0xff, (byte) 0xd8, (byte) 0xff, 0x00});

        assertThrows(IllegalArgumentException.class,
                () -> limited.analyze(image, new ImageVerificationRequest()));
    }
}
