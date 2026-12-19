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

    @Test
    void parsesGeminiCandidatesPayloadCleanly() throws Exception {
        String geminiPayload = """
                {
                  "candidates": [{
                    "content": {
                      "parts": [{
                        "text": "{\\"packagingAvailable\\": true, \\"overallConfidence\\": 0.94, \\"medicineName\\": {\\"value\\": \\"Paracetamol\\", \\"confidence\\": 0.96}, \\"dosage\\": {\\"value\\": \\"500mg\\", \\"confidence\\": 0.92}, \\"quantity\\": {\\"value\\": \\"10\\", \\"confidence\\": 0.90}, \\"expiryDate\\": {\\"value\\": \\"2028-06\\", \\"confidence\\": 0.91}}"
                      }]
                    }
                  }]
                }
                """;
        var method = MedicineImageAnalysisService.class.getDeclaredMethod("parse", String.class, String.class, String.class);
        method.setAccessible(true);
        ImageVerificationResponse result = (ImageVerificationResponse) method.invoke(service, geminiPayload, null, null);
        assertTrue(result.isAnalysisAvailable());
        assertEquals("Paracetamol", result.getMedicineName());
        assertEquals("500mg", result.getDosage());
        assertEquals(10, result.getQuantity());
        assertEquals("2028-06-01", result.getExpiryDate());
    }
}
