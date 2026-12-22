package com.medicycle.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medicycle.dto.request.ImageVerificationRequest;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class AssistantWorkflowTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void allRoleShortcutsWorkWithoutAnExternalProvider() {
        WorkAssistantService assistant = new WorkAssistantService("", "", "", 256, 1, mapper);
        check(assistant, "DONOR", "How do I donate medicine?", "Donate Medicine",
                "What happens after I submit a donation?", "pharmacy reviews", "Where can I track my donation?", "My Donations");
        check(assistant, "RECIPIENT", "How do I request medicine?", "Medicine Pool",
                "How can I track my request?", "My Requests", "What should I prepare for a request?", "prescription");
        check(assistant, "DELIVERY_PARTNER", "How do I accept a delivery?", "available delivery",
                "How do I update delivery status?", "Confirm Pickup", "How do I confirm a handoff?", "Confirm Arrival");
        check(assistant, "PHARMACY", "How do I review a donation?", "Verify Donations & QR",
                "How do I update inventory?", "Inventory", "How do I handle a medicine request?", "Requests");
        check(assistant, "DOCTOR", "Where can I review appointments?", "Dashboard",
                "How does doctor verification work?", "Verification", "How do I update an appointment?", "Decline");
        check(assistant, "ADMIN", "What can I review in Verifications?", "Verifications",
                "Where are platform reports?", "Reports", "How do I manage users?", "Users");
        assertFalse(assistant.answer("DONOR", "How can I manage users?").contains("Open Users"));
    }

    private void check(WorkAssistantService assistant, String role, String... pairs) {
        var answers = new java.util.HashSet<String>();
        for (int i = 0; i < pairs.length; i += 2) {
            String answer = assistant.answer(role, pairs[i]);
            assertTrue(answer.contains(pairs[i + 1]), pairs[i]);
            assertTrue(answers.add(answer), "Duplicate shortcut answer for " + role);
        }
    }

    @Test
    void dedicatedKeySelectsOnlyTheGoogleEndpoint() {
        GeminiSettings enabled = new GeminiSettings(" example ", "model");
        assertEquals("example", enabled.keyOr("legacy"));
        assertEquals("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
                enabled.urlOr("https://other.example"));
        assertEquals("model", enabled.modelOr("legacy-model"));
        GeminiSettings disabled = new GeminiSettings(" ", "model");
        assertEquals("legacy", disabled.keyOr("legacy"));
        assertEquals("https://other.example", disabled.urlOr("https://other.example"));
        assertEquals("legacy-model", disabled.modelOr("legacy-model"));
    }

    @Test
    void shortAnswerBudgetUsesMinimalThinkingOnlyOnTheSupportedGoogleModel() {
        var google = mapper.createObjectNode();
        GeminiSettings.configureChat(google, GeminiSettings.CHAT_URL, "gemini-helium", 1024);
        assertEquals("minimal", google.get("reasoning_effort").asText());
        assertEquals(1024, google.get("max_tokens").asInt());
        var lite = mapper.createObjectNode();
        GeminiSettings.configureChat(lite, GeminiSettings.CHAT_URL, "gemini-3.1-flash-lite", 1024);
        assertEquals("minimal", lite.get("reasoning_effort").asText());
        var other = mapper.createObjectNode();
        GeminiSettings.configureChat(other, "https://other.example", "gemini-helium", 256);
        assertFalse(other.has("reasoning_effort"));
        GeminiSettings.configureChat(other, GeminiSettings.CHAT_URL, "another-model", 256);
        assertFalse(other.has("reasoning_effort"));
    }

    @Test
    void transientGeminiOutageCanRecoverWithoutRetryingOtherErrors() {
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var unavailable = new WebClientResponseException(503, "Unavailable", null, null, null);
        var response = Mono.defer(() -> calls.incrementAndGet() == 1
                ? Mono.<String>error(unavailable) : Mono.just("ok"));
        assertEquals("ok", response.retryWhen(GeminiSettings.retryUnavailable(GeminiSettings.CHAT_URL)).block());
        assertEquals(2, calls.get());

        var invalid = new WebClientResponseException(400, "Invalid request", null, null, null);
        var rejected = Mono.error(invalid).doOnSubscribe(sub -> calls.incrementAndGet());
        assertSame(invalid, assertThrows(WebClientResponseException.class, () ->
                rejected.retryWhen(GeminiSettings.retryUnavailable(GeminiSettings.CHAT_URL)).block()));
        assertEquals(3, calls.get());
        calls.set(0);
        assertSame(unavailable, assertThrows(WebClientResponseException.class, () ->
                response.retryWhen(GeminiSettings.retryUnavailable("https://other.example")).block()));
        assertEquals(1, calls.get());
    }

    @Test
    void providerGetsTheQuestionAndPartiallyReadablePackagesStillWork() throws Exception {
        AtomicReference<String> payload = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat", exchange -> {
            String request = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            payload.set(request);
            String reply = request.contains("image_url") ? """
                    {"medicineName":{"value":"Example","confidence":0.96},
                     "expiryDate":{"value":"2030-05","confidence":0.12},
                     "quantity":{"value":"1.5","confidence":0.96},
                     "packagingAvailable":true,"overallConfidence":0.92}
                    """ : "Example reply";
            byte[] response = mapper.writeValueAsBytes(Map.of("choices",
                    java.util.List.of(Map.of("message", Map.of("content", reply)))));
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/chat";
            var assistant = new WorkAssistantService("test", url, "model", 512, 5, mapper);
            assertEquals("Example reply", assistant.answer("DONOR", "Where are my notifications?"));
            assertTrue(payload.get().contains("Where are my notifications?"));
            assertTrue(payload.get().contains("DONOR"));
            var vision = new MedicineImageAnalysisService("test", url, "model", 512, 5, 1024, true, .60, .85, mapper);
            var photo = new MockMultipartFile("image", "label.jpg", "image/jpeg",
                    new byte[]{(byte) 0xff, (byte) 0xd8, (byte) 0xff, 0});
            var result = vision.analyze(photo, new ImageVerificationRequest());
            assertTrue(result.isAnalysisAvailable());
            assertEquals("Example", result.getMedicineName());
            assertNull(result.getExpiryDate());
            assertNull(result.getQuantity());
        } finally {
            server.stop(0);
        }
    }
}
