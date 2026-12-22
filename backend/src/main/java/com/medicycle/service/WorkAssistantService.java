package com.medicycle.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.medicycle.dto.request.WorkAssistantRequest.Turn;
import io.netty.channel.ChannelOption;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.HttpClient;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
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

    private static final Map<String, String> TOPICS = Map.of(
            "DONOR", "donating medicine, scanning a package or tracking a donation",
            "RECIPIENT", "finding medicine, attaching a prescription or tracking a request",
            "DELIVERY_PARTNER", "accepting a job, getting directions or confirming a handoff",
            "PHARMACY", "verifying a donation, checking stock or reviewing a request",
            "DOCTOR", "verification, appointments or completing a consultation",
            "ADMIN", "managing users, reviewing verifications or reading reports"
    );

    private final WebClient client;
    private final ObjectMapper mapper;
    private final String apiKey;
    private final String apiUrl;
    private final String model;
    private final int maxTokens;
    private final int timeoutSeconds;

    @Autowired
    WorkAssistantService(GeminiSettings gemini,
            @Value("${llm.api.key:}") String apiKey,
            @Value("${llm.api.url:https://api.openai.com/v1/chat/completions}") String apiUrl,
            @Value("${llm.model:gpt-4o-mini}") String model,
            @Value("${llm.max-tokens:1024}") int maxTokens,
            @Value("${llm.timeout-seconds:15}") int timeoutSeconds,
            ObjectMapper mapper) {
        this(gemini.keyOr(apiKey), gemini.urlOr(apiUrl), gemini.modelOr(model),
                maxTokens, timeoutSeconds, mapper);
    }

    public WorkAssistantService(
            String apiKey,
            String apiUrl,
            String model,
            int maxTokens,
            int timeoutSeconds,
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
        return answer(role, message, List.of());
    }

    public String answer(String role, String message, List<Turn> history) {
        String normalizedRole = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);
        String guidance = ROLE_GUIDANCE.get(normalizedRole);
        if (guidance == null) return "I can help with MediCycle account and workflow questions. Please contact support if you need help with your role.";
        String question = message == null ? "" : message.trim().toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ").replaceFirst("[.!?]+$", "");
        String topics = TOPICS.get(normalizedRole);
        if (question.matches("(hi+|hey+|hello+|good (morning|afternoon|evening)|namaste)( there| assistant| bot)?")) {
            return "Hi! Do you need help with " + topics + "?";
        }
        if (question.matches("(thank you|thanks|thank you so much|thanks a lot|ok thanks)")) {
            return "You're welcome! Is there another step you'd like help with?";
        }
        if (question.matches("help|who are you|what can you do|how can you help( me)?")) {
            return "I can walk you through " + topics + ". Which task are you working on?";
        }
        if (question.matches("bye|goodbye|see you")) return "Goodbye! Come back any time you need help.";
        if (question.matches("how are you( doing)?")) return "I'm ready to help. What are you working on today?";
        if (question.matches(".*\\b(diagnose|dosage|treatment|symptoms|prescribe|should i take)\\b.*")) {
            return "I can help with MediCycle tasks. For medical decisions, please consult a qualified clinician.";
        }
        String help = workflowHelp(normalizedRole, question);
        // Leave nuanced questions and follow-ups to the provider, even if they contain a shortcut keyword.
        boolean detailed = question.matches(".*\\b(why|failed|error|cannot|can't|unable|instead|what if|explain|again|still)\\b.*")
                || question.length() > 85 || (!history.isEmpty() && question.matches(".*\\b(it|that|those|this|them|next)\\b.*"));
        if (help != null && !detailed && (history.isEmpty()
                || !help.equals(history.get(history.size() - 1).answer()))) return help;
        if (!StringUtils.hasText(apiKey) || question.isEmpty()) return offlineAnswer(normalizedRole, question, history, help);
        try {
            ObjectNode request = mapper.createObjectNode();
            String endpoint = apiUrl.startsWith("https://generativelanguage.googleapis.com/") ? GeminiSettings.CHAT_URL : apiUrl;
            GeminiSettings.configureChat(request, endpoint, model, Math.min(maxTokens, 1024));
            request.put("temperature", 0.3);
            var messages = request.putArray("messages");
            messages.addObject().put("role", "system").put("content",
                    "You are MediCycle's work process assistant. The authenticated user's role is " + normalizedRole + ". " + guidance +
                            " Answer the latest question directly, using earlier messages only for context. Do not repeat earlier instructions unless asked. You cannot see live stock or account records. Catalog entries can be out of stock. Answer only questions about using MediCycle and that role's work processes. Be concise, practical, and do not claim to perform actions. If asked for medical diagnosis or treatment, direct the user to the separate medical assistant or a clinician. If unsure about an app feature, say so and suggest contacting support.");
            for (Turn turn : history) {
                messages.addObject().put("role", "user").put("content", turn.question());
                messages.addObject().put("role", "assistant").put("content", turn.answer());
            }
            messages.addObject().put("role", "user").put("content", message.trim());
            String body = client.post().uri(endpoint)
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(mapper.writeValueAsString(request))
                    .retrieve().bodyToMono(String.class)
                    .retryWhen(GeminiSettings.retryUnavailable(endpoint))
                    .timeout(Duration.ofSeconds(timeoutSeconds)).block();
            JsonNode root = mapper.readTree(body == null ? "{}" : body);
            String answer = root.path("choices").path(0).path("message").path("content").asText("").trim();
            if (StringUtils.hasText(answer)) return answer;
            log.warn("Work assistant returned no text");
        } catch (WebClientResponseException ex) {
            log.warn("Work assistant AI call failed (HTTP {})", ex.getStatusCode().value());
        } catch (Exception ex) {
            log.warn("Work assistant AI call failed; using role guidance: {}", reactor.core.Exceptions.unwrap(ex).getClass().getSimpleName());
        }
        return offlineAnswer(normalizedRole, question, history, help);
    }

    // Answer common UI questions immediately, even when the external model is offline.
    private String workflowHelp(String role, String question) {
        if (question.matches(".*\\b(theme|dark mode|light mode)\\b.*")) {
            return "Use the sun and moon switch in the header. This browser remembers your choice.";
        }
        return switch (role) {
            case "DONOR" -> {
                if (question.matches(".*(expir|batch number|lot number).*"))
                    yield "Check the printed batch number and expiry on the package. In Donate Medicine, enter the batch and expiry month exactly as printed. You cannot donate expired medicine.";
                if (question.contains("reject"))
                    yield "Open My Donations and check the pharmacy's remarks for that batch. Contact the pharmacy if the reason is unclear.";
                if (question.matches(".*(scan|photo|ocr|image|label).*"))
                    yield "In Donate Medicine, upload a clear photo and choose Scan Medicine. Review the printed text and correct any missing fields before submitting.";
                if (question.matches(".*(track|status|history|my donations|where is).*"))
                    yield "Open My Donations and find the medicine and batch. Check its current status and any pharmacy feedback there.";
                if (question.matches(".*(after|submitted|pending|review|approval|pickup).*"))
                    yield "After submission a pharmacy reviews the donation. Check My Donations for the decision and follow the pickup instructions for an approved batch.";
                if (question.matches(".*(how .*donat|create .*donation|donate medicine).*"))
                    yield "Open Donate Medicine, upload the package photo and enter the medicine, quantity, batch and expiry. Review the pickup details and submit for pharmacy verification.";
                yield null;
            }
            case "RECIPIENT" -> {
                if (question.matches(".*(cancel|withdraw|change my request).*"))
                    yield "Check the status in My Requests. For a change or cancellation, contact the handling pharmacy with your request number before collection.";
                if (question.matches(".*(how many|how much|quantity|limit).*"))
                    yield "Open the medicine details in Medicine Pool to see the current quantity across all batches. You can request a whole number up to that amount.";
                if (question.matches(".*(out of stock|in stock|stock|not available|availability|available medicines|no medicines|missing medicine|see any medicine|catalog).*"))
                    yield "Medicine Pool lists the whole catalog. Only confirmed, unexpired pharmacy stock that hasn't been reserved can be requested. Look for View & Request. Out of stock entries still have View Details.";
                if (question.contains("reject"))
                    yield "Check My Requests for the decision and look in Notifications for feedback. If a document was unclear, check the prescription requirements before making a new request.";
                if (question.matches(".*(scan|ocr|read a label).*"))
                    yield "In Medicine Pool, open Read a label or prescription. Choose a photo and select Scan image. Check the detected name before searching.";
                if (question.matches(".*(delivery|delivered|courier).*"))
                    yield "Open Track Delivery to see deliveries for your requests. If no delivery is listed, check My Requests for the pharmacy decision.";
                if (question.matches(".*(after|next|pending|submitted).*"))
                    yield "After submission, open My Requests to check the pharmacy decision. If delivery is arranged, follow it in Track Delivery.";
                if (question.matches(".*(find|search|browse|medicine pool).*"))
                    yield "Use the search box on your dashboard or open Medicine Pool. Type a name or choose a category. In-stock batches appear first.";
                if (question.matches(".*(prescription|prepare|document|upload|scan|ocr).*"))
                    yield "Check the available quantity in Medicine Pool. If a prescription is required, attach the original photo or PDF. Scan image lets you check printed text on a photo before submitting.";
                if (question.matches(".*(track|status|delivery|my requests|pending).*"))
                    yield "Check My Requests for the pharmacy decision. Once delivery is arranged, open Track Delivery to follow its progress.";
                if (question.matches(".*(how .*request|find medicine|search|medicine pool).*"))
                    yield "Open Medicine Pool, search for the medicine, and open its details. Enter the quantity, attach any required prescription and submit the request.";
                yield null;
            }
            case "DELIVERY_PARTNER" -> {
                if (question.matches(".*(history|completed jobs|past deliveries).*"))
                    yield "Open History to review completed deliveries. Match the delivery number to the job you want to check.";
                if (question.matches(".*(approval|pending|verification).*"))
                    yield "On Approval Pending, use Check Approval Status. Available jobs appear on your Dashboard after approval.";
                if (question.matches(".*(route|direction|map).*"))
                    yield "Find the active job on your Dashboard and choose Open directions. Check the destination before starting the route.";
                if (question.matches(".*(handoff|arrival|arrive|drop.off).*"))
                    yield "At the destination, verify the delivery and choose Confirm Arrival on the active job. Follow the handoff instructions shown for that delivery.";
                if (question.matches(".*(status|pick.?up|in transit).*"))
                    yield "On your Dashboard, select the assigned job. Use Confirm Pickup after collecting the package and Confirm Arrival when you reach the destination.";
                if (question.matches(".*(accept|available|find .*job).*"))
                    yield "Once your account is approved, open Dashboard. Review the available delivery route and accept a job you can complete. Check that it appears among your assigned jobs.";
                yield null;
            }
            case "PHARMACY" -> {
                if (question.matches(".*(incoming|receiv|receipt).*"))
                    yield "Open Incoming Deliveries and locate the delivered batch. Check the package and confirm the quantity actually received before adding it to inventory.";
                if (question.contains("report"))
                    yield "Open Reports for the inventory summary and medicine request activity. Use Inventory to inspect an individual medicine.";
                if (question.matches(".*(dispens|handoff|scan qr|pickup).*"))
                    yield "In Requests, review the prescription and approve the request for pickup. At handoff, scan the matching donation QR and check the confirmation.";
                if (question.matches(".*(inventory|stock|reserved).*"))
                    yield "Open Inventory and locate the medicine by name and batch. Check available and reserved units. Use Verify Donations & QR to process new batches and Requests for distribution.";
                if (question.contains("request"))
                    yield "Open Requests, check the requested quantity and attached prescription if required. Review stock before recording your decision and follow the handoff instructions.";
                if (question.matches(".*(donation|qr|batch).*"))
                    yield "Open Verify Donations & QR and select the donation. Check the package, batch and expiry before recording the decision. Confirm the selected batch before using its QR code.";
                yield null;
            }
            case "DOCTOR" -> {
                if (question.matches(".*(finish|complete).*"))
                    yield "Open Dashboard and find the confirmed appointment. After the consultation, choose Complete and check the updated status.";
                if (question.contains("decline"))
                    yield "On Dashboard, find the requested appointment and choose Decline. This option is available while the request is pending.";
                if (question.matches(".*(verif|license|registration).*"))
                    yield "Open Verification and provide your professional details and documents. Check the review status there before using the doctor dashboard.";
                if (question.matches(".*(update|confirm|decline|complete).*"))
                    yield "Find the appointment on Dashboard. Use Confirm or Decline for a requested appointment. After a confirmed consultation, choose Complete.";
                if (question.matches(".*(appointment|consultation).*"))
                    yield "Open your doctor Dashboard to review appointment requests. Check the scheduled time, notes and current status on the appointment card.";
                yield null;
            }
            case "ADMIN" -> {
                if (question.matches(".*(catalog|medicine|stock).*"))
                    yield "Open Medicines for the catalog. The dashboard counts all catalog records, including those with no requestable pharmacy stock.";
                if (question.contains("settings"))
                    yield "Open Settings from the admin sidebar and select the section for the preference you want to change.";
                if (question.matches(".*(verif|approv|license).*"))
                    yield "Open Verifications to review pending staff applications. Match the submitted details to the documents before recording an approval or rejection.";
                if (question.matches(".*(report|statistic|analytics).*"))
                    yield "Open Reports from the admin sidebar for platform activity. Use Dashboard for the overview and Medicines to inspect individual records.";
                if (question.matches(".*(user|account|role).*"))
                    yield "Open Users, locate the account and check its role and verification status. Review the selected account before confirming a change.";
                yield null;
            }
            default -> null;
        };
    }

    private String offlineAnswer(String role, String question, List<Turn> history, String help) {
        if (question.matches(".*\\b(notification|notifications|alerts)\\b.*"))
            return "Select the bell in the header to open Notifications and review recent updates.";
        if (question.matches(".*\\b(profile|phone|address|location)\\b.*"))
            return "Open Profile to review your contact and location details. Check your changes before saving.";
        if (!history.isEmpty() && question.matches("(and )?(what next|what happens next|then what|what about after that)")) {
            String previous = history.get(history.size() - 1).question().toLowerCase(Locale.ROOT);
            if (role.equals("DONOR") && previous.contains("donat")) return workflowHelp(role, "submitted");
            if (role.equals("RECIPIENT") && previous.contains("request")) return workflowHelp(role, "submitted");
            if (role.equals("DELIVERY_PARTNER") && previous.contains("accept")) return workflowHelp(role, "pickup");
            if (role.equals("PHARMACY") && previous.contains("donation")) return workflowHelp(role, "receipt");
            if (role.equals("DOCTOR") && previous.contains("confirm")) return workflowHelp(role, "complete");
        }
        if (question.matches(".*(error|fail|unable|can't|cannot|stuck).*"))
            return "Which page were you on, and what happened after you clicked? Leave out personal details.";
        if (help != null && (history.isEmpty() || !help.equals(history.get(history.size() - 1).answer()))) return help;
        if (!history.isEmpty() && history.get(history.size() - 1).answer().startsWith("I couldn't find"))
            return "I still need a little more context. What did you expect to happen, and what did the page show instead?";
        return "I couldn't find a specific answer for that. Which step are you on? I can help with " + TOPICS.get(role) + ".";
    }
}
