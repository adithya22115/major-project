package com.medicycle.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.netty.channel.ChannelOption;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;
import java.util.Map;

@Service
public class WorkAssistantService {
    private static final Logger log = LoggerFactory.getLogger(WorkAssistantService.class);
    private static final Map<String, String> ROLE_GUIDANCE = Map.of(
            "DONOR", "Guide donors through creating medicine donations, eligibility details, pickup/drop-off, and donation status. Remind them that a pharmacy verifies every donation before redistribution.",
            "RECIPIENT", "Guide recipients through browsing available medicines, submitting requests, prescription requirements, and request or delivery tracking. Do not give diagnosis, dosage, or treatment advice; direct medical questions to the MediCycle medical assistant or a clinician.",
            "DELIVERY_PARTNER", "Guide delivery partners through approval, finding and accepting available deliveries, pickup, in-transit updates, map directions, proof of handoff, and confirming arrival.",
            "PHARMACY", "Guide pharmacy users through license verification, reviewing and approving donations, medicine inventory, QR scanning, fulfilling recipient requests, and delivery handoff.",
            "DOCTOR", "Guide doctors through account verification, appointment requests, patient consultations, and MediCycle workflows. Do not invent patient data or claim an appointment is booked unless the app confirms it.",
            "ADMIN", "Guide administrators through the dashboard, user management, pharmacy and doctor verification, donation and request oversight, reports, and settings. Never claim to have changed platform data."
    );

    private final WebClient client;
    private final ObjectMapper mapper;
    private final String apiKey;
    private final String apiUrl;
    private final String model;
    private final int maxTokens;
    private final int timeoutSeconds;

    public WorkAssistantService(
            @Value("${llm.api.key:}") String apiKey,
            @Value("${llm.api.url:https://api.openai.com/v1/chat/completions}") String apiUrl,
            @Value("${llm.model:gpt-4o-mini}") String model,
            @Value("${llm.max-tokens:1024}") int maxTokens,
            @Value("${llm.timeout-seconds:15}") int timeoutSeconds,
            ObjectMapper mapper) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.apiUrl = apiUrl == null ? "" : apiUrl.trim();
        this.model = model == null ? "gpt-4o-mini" : model.trim();
        this.maxTokens = maxTokens;
        this.timeoutSeconds = timeoutSeconds;
        this.mapper = mapper;
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, timeoutSeconds * 1000)
                .responseTimeout(Duration.ofSeconds(timeoutSeconds));
        this.client = WebClient.builder()
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .build();
    }

    public String answer(String role, String message) {
        String normalizedRole = role == null ? "" : role.toUpperCase();
        String guidance = ROLE_GUIDANCE.get(normalizedRole);
        if (guidance == null) return "I can help with MediCycle account and workflow questions. Please contact support if you need help with your role.";
        if (!StringUtils.hasText(apiKey)) return fallback(normalizedRole);
        try {
            ObjectNode request = mapper.createObjectNode();
            request.put("model", model);
            request.put("max_tokens", Math.min(maxTokens, 500));
            request.put("temperature", 0.3);
            var messages = request.putArray("messages");
            messages.addObject().put("role", "system").put("content",
                    "You are MediCycle's work process assistant. The authenticated user's role is " + normalizedRole + ". " + guidance +
                            " Answer only questions about using MediCycle and that role's work processes. Be concise, practical, and do not claim to perform actions. If asked for medical diagnosis or treatment, direct the user to the separate medical assistant or a clinician. If unsure about an app feature, say so and suggest contacting support.");
            messages.addObject().put("role", "user").put("content", message.trim());
            String body = client.post().uri(apiUrl)
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(mapper.writeValueAsString(request))
                    .retrieve().bodyToMono(String.class)
                    .timeout(Duration.ofSeconds(timeoutSeconds)).block();
            JsonNode root = mapper.readTree(body == null ? "{}" : body);
            String answer = root.path("choices").path(0).path("message").path("content").asText("").trim();
            if (StringUtils.hasText(answer)) return answer;
        } catch (Exception ex) {
            log.warn("Work assistant AI call failed; using role guidance: {}", ex.getMessage());
        }
        return fallback(normalizedRole);
    }

    private String fallback(String role) {
        return switch (role) {
            case "DONOR" -> "To donate, sign in and open Donate Medicine. Add the medicine and expiry details, submit the donation, then follow its status. A pharmacy must review and approve it before it can be redistributed.";
            case "RECIPIENT" -> "Open Medicine Pool to browse available items and submit a request. Include any requested prescription details, then use Requests to follow its status. For diagnosis, dosage, or treatment questions, use the separate medical assistant or contact a clinician.";
            case "DELIVERY_PARTNER" -> "After your account is approved, open available deliveries, accept a job, and follow the pickup and destination details. Update the delivery status as you go and confirm arrival or handoff in the app.";
            case "PHARMACY" -> "Complete pharmacy license verification first. From your dashboard, review pending donations, verify medicine condition and expiry, then update inventory and handle recipient requests through the Requests and Inventory sections.";
            case "DOCTOR" -> "Complete your professional verification, then use your dashboard and appointment section to review consultation requests and update their status. Contact support if your verification or appointment information looks incorrect.";
            default -> "Use the Admin dashboard to review platform activity. The Users, Verifications, Reports, and Settings sections provide the main administrative workflows. Confirm changes in the app before assuming an action was completed.";
        };
    }
}
