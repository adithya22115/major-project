package com.medicycle.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.medicycle.dto.request.ImageVerificationRequest;
import com.medicycle.dto.response.ImageVerificationResponse;
import com.medicycle.dto.response.ImageFieldConfidence;
import io.netty.channel.ChannelOption;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.HttpClient;

import java.io.IOException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@Slf4j
public class MedicineImageAnalysisService {
    private static final String PROMPT = """
            Follow this decision order: first determine whether medicine packaging is visible.
            If packaging is not available, set packagingAvailable=false and do not guess any text.
            If packaging is visible, read only legible information. Return ONLY valid JSON (no markdown).
            Every extracted field must be an object with value and confidence (0 to 1), or null when unreadable.
            Use these keys: medicineName, genericName, brandName, dosage, medicineForm, quantity,
            expiryDate, manufactureDate, batchNumber, manufacturer, requiresPrescription,
            overallConfidence, packagingAvailable, warnings.
            Write packagingAvailable as a boolean, overallConfidence as a number, and warnings as an array.
            Use compact JSON. Omit any fields that are unreadable.
            Dates must use YYYY-MM-DD or YYYY-MM when visible. Quantity must be a positive integer.
            Never infer, invent, or use general medical knowledge to fill a missing field.
            """;

    private final WebClient webClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String apiUrl;
    private final String model;
    private final int maxTokens;
    private final int timeoutSeconds;
    private final long maxImageSize;
    private final boolean analysisEnabled;
    private final double lowConfidenceThreshold;
    private final double highConfidenceThreshold;

    @Autowired
    MedicineImageAnalysisService(GeminiSettings gemini,
            @Value("${medicine.analysis.api.key:}") String apiKey,
            @Value("${medicine.analysis.api.url:https://api.openai.com/v1/chat/completions}") String apiUrl,
            @Value("${medicine.analysis.model:gpt-4o-mini}") String model,
            @Value("${llm.max-tokens:1024}") int maxTokens,
            @Value("${medicine.analysis.timeout-seconds:20}") int timeoutSeconds,
            @Value("${medicine.analysis.max-image-bytes:5242880}") long maxImageSize,
            @Value("${medicine.analysis.enabled:true}") boolean analysisEnabled,
            @Value("${medicine.analysis.low-confidence-threshold:0.60}") double lowConfidenceThreshold,
            @Value("${medicine.analysis.high-confidence-threshold:0.85}") double highConfidenceThreshold,
            ObjectMapper objectMapper) {
        this(gemini.keyOr(apiKey), gemini.urlOr(apiUrl), gemini.modelOr(model),
                maxTokens, timeoutSeconds, maxImageSize, analysisEnabled, lowConfidenceThreshold, highConfidenceThreshold, objectMapper);
    }

    public MedicineImageAnalysisService(
            String apiKey,
            String apiUrl,
            String model,
            int maxTokens,
            int timeoutSeconds,
            long maxImageSize,
            boolean analysisEnabled,
            double lowConfidenceThreshold,
            double highConfidenceThreshold,
            ObjectMapper objectMapper) {
        this.apiKey = sanitizeConfigValue(apiKey);
        this.apiUrl = sanitizeConfigValue(apiUrl);
        this.model = sanitizeConfigValue(model);
        this.maxTokens = maxTokens;
        this.timeoutSeconds = timeoutSeconds;
        this.maxImageSize = maxImageSize;
        this.analysisEnabled = analysisEnabled;
        this.lowConfidenceThreshold = lowConfidenceThreshold;
        this.highConfidenceThreshold = highConfidenceThreshold;
        this.objectMapper = objectMapper;
        HttpClient client = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, timeoutSeconds * 1000)
                .responseTimeout(Duration.ofSeconds(timeoutSeconds));
        this.webClient = WebClient.builder()
                .clientConnector(new ReactorClientHttpConnector(client))
                .codecs(c -> c.defaultCodecs().maxInMemorySize(1024 * 1024))
                .build();
    }

    public ImageVerificationResponse analyze(MultipartFile image, ImageVerificationRequest request) {
        validateImage(image);
        String suppliedName = clean(request == null ? null : request.getMedicineName());
        String suppliedDosage = clean(request == null ? null : request.getDosage());
        List<String> warnings = new ArrayList<>();
        ImageVerificationResponse response;

        if (!analysisEnabled) {
            warnings.add("AI image analysis is disabled by configuration.");
            response = fallback(suppliedName, suppliedDosage, warnings);
        } else if (!StringUtils.hasText(apiKey)) {
            warnings.add("AI image analysis is unavailable because no API key is configured.");
            response = fallback(suppliedName, suppliedDosage, warnings);
        } else {
            try {
                response = parse(callVision(image), suppliedName, suppliedDosage);
            } catch (WebClientResponseException ex) {
                log.warn("Medicine image analysis failed (HTTP {})", ex.getStatusCode().value());
                warnings.add("AI image analysis could not be completed; please verify the label manually.");
                response = fallback(suppliedName, suppliedDosage, warnings);
            } catch (Exception ex) {
                log.warn("Medicine image analysis failed: {}", reactor.core.Exceptions.unwrap(ex).getClass().getSimpleName());
                warnings.add("AI image analysis could not be completed; please verify the label manually.");
                response = fallback(suppliedName, suppliedDosage, warnings);
            }
        }
        return applySafetyDecision(addComparisons(response, suppliedName, suppliedDosage));
    }

    private boolean isNativeGeminiProvider() {
        if (apiUrl == null) return false;
        String lower = apiUrl.toLowerCase(Locale.ROOT);
        return lower.contains("generativelanguage.googleapis.com") && !lower.contains("/openai/");
    }

    private String callVision(MultipartFile image) throws Exception {
        String mediaType = image.getContentType().toLowerCase(Locale.ROOT);
        String base64 = java.util.Base64.getEncoder().encodeToString(image.getBytes());
        if (isNativeGeminiProvider()) {
            return callGeminiVision(mediaType, base64);
        }
        String dataUri = "data:" + mediaType + ";base64," + base64;
        ObjectNode root = objectMapper.createObjectNode();
        GeminiSettings.configureChat(root, apiUrl, model, maxTokens);
        ArrayNode messages = root.putArray("messages");
        messages.addObject().put("role", "system").put("content", PROMPT);
        ObjectNode user = messages.addObject();
        user.put("role", "user");
        ArrayNode content = user.putArray("content");
        content.addObject().put("type", "text").put("text", "Analyze this medicine image.");
        content.addObject().put("type", "image_url").putObject("image_url").put("url", dataUri);
        String body = webClient.post().uri(apiUrl)
                .header("Authorization", "Bearer " + apiKey)
                .contentType(MediaType.APPLICATION_JSON).bodyValue(objectMapper.writeValueAsString(root))
                .retrieve().bodyToMono(String.class)
                .retryWhen(GeminiSettings.retryUnavailable(apiUrl))
                .timeout(Duration.ofSeconds(timeoutSeconds)).block();
        if (!StringUtils.hasText(body)) throw new IOException("Empty vision response");
        return body;
    }

    private String callGeminiVision(String mediaType, String base64) throws Exception {
        ObjectNode root = objectMapper.createObjectNode();
        ArrayNode contents = root.putArray("contents");
        ObjectNode content = contents.addObject();
        content.put("role", "user");
        ArrayNode parts = content.putArray("parts");
        parts.addObject().put("text", PROMPT + "\nAnalyze this medicine image.");
        ObjectNode inlineData = parts.addObject().putObject("inlineData");
        inlineData.put("mimeType", mediaType);
        inlineData.put("data", base64);
        ObjectNode generationConfig = root.putObject("generationConfig");
        generationConfig.put("maxOutputTokens", maxTokens);
        generationConfig.put("responseMimeType", "application/json");

        String endpoint = apiUrl;
        if (!endpoint.contains(":generateContent")) {
            endpoint = endpoint.replaceAll("/+$", "") + "/" + model + ":generateContent";
        }
        try {
            return postGeminiVision(endpoint, root);
        } catch (WebClientResponseException ex) {
            if (ex.getStatusCode().value() == 404 && !endpoint.contains("gemini-2.5-flash")) {
                log.warn("Gemini vision model '{}' returned 404; retrying with gemini-2.5-flash", model);
                String fallbackEndpoint = apiUrl.replaceAll("/+$", "").replaceAll("/[^/]+:generateContent$", "")
                        + "/gemini-2.5-flash:generateContent";
                return postGeminiVision(fallbackEndpoint, root);
            }
            throw ex;
        }
    }

    private String postGeminiVision(String endpoint, ObjectNode root) throws Exception {
        String body = webClient.post().uri(endpoint)
                .header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(objectMapper.writeValueAsString(root))
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .block();
        if (!StringUtils.hasText(body)) throw new IOException("Empty Gemini vision response");
        return body;
    }

    private ImageVerificationResponse parse(String body, String suppliedName, String suppliedDosage) throws IOException {
        JsonNode root = objectMapper.readTree(body);
        String text;
        if (root.has("candidates")) {
            text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
        } else {
            JsonNode choices = root.path("choices");
            if (!choices.isArray() || choices.isEmpty()) throw new IOException("Invalid vision response");
            text = choices.get(0).path("message").path("content").asText("");
        }
        if (!StringUtils.hasText(text)) throw new IOException("Empty vision text response");
        JsonNode json = objectMapper.readTree(stripCodeFence(text));
        Map<String, ImageFieldConfidence> fieldConfidence = new LinkedHashMap<>();
        ImageFieldConfidence medicineNameField = readField(json, "medicineName");
        ImageFieldConfidence genericNameField = readField(json, "genericName");
        ImageFieldConfidence brandNameField = readField(json, "brandName");
        ImageFieldConfidence dosageField = readField(json, "dosage");
        ImageFieldConfidence formField = readField(json, "medicineForm");
        ImageFieldConfidence quantityField = readField(json, "quantity");
        ImageFieldConfidence expiryField = readField(json, "expiryDate");
        ImageFieldConfidence manufactureField = readField(json, "manufactureDate");
        ImageFieldConfidence batchField = readField(json, "batchNumber");
        ImageFieldConfidence manufacturerField = readField(json, "manufacturer");
        ImageFieldConfidence prescriptionField = readField(json, "requiresPrescription");
        fieldConfidence.put("medicineName", medicineNameField);
        fieldConfidence.put("genericName", genericNameField);
        fieldConfidence.put("brandName", brandNameField);
        fieldConfidence.put("dosage", dosageField);
        fieldConfidence.put("medicineForm", formField);
        fieldConfidence.put("quantity", quantityField);
        fieldConfidence.put("expiryDate", expiryField);
        fieldConfidence.put("manufactureDate", manufactureField);
        fieldConfidence.put("batchNumber", batchField);
        fieldConfidence.put("manufacturer", manufacturerField);
        fieldConfidence.put("requiresPrescription", prescriptionField);
        String expiry = validDate(valueIfPrefillable(expiryField));
        Integer quantity = validQuantity(parseInteger(valueIfPrefillable(quantityField)));
        Double confidence = validConfidence(readNumber(json, "overallConfidence", -1));
        boolean packagingAvailable = json.path("packagingAvailable").asBoolean(false);
        List<String> fields = new ArrayList<>();
        if (!prefillable(medicineNameField)) fields.add("medicineName");
        if (!prefillable(dosageField)) fields.add("dosage");
        if (expiry == null) fields.add("expiryDate");
        if (quantity == null) fields.add("quantity");
        return ImageVerificationResponse.builder()
                .medicineName(valueIfPrefillable(medicineNameField))
                .genericName(valueIfPrefillable(genericNameField))
                .brandName(valueIfPrefillable(brandNameField))
                .dosage(valueIfPrefillable(dosageField))
                .medicineForm(valueIfPrefillable(formField))
                .manufacturer(valueIfPrefillable(manufacturerField))
                .batchNumber(valueIfPrefillable(batchField))
                .expiryDate(expiry)
                .manufactureDate(validDate(manufactureField == null ? null : manufactureField.getValue()))
                .requiresPrescription(parseBoolean(prescriptionField))
                .quantity(quantity)
                .confidence(confidence).overallConfidence(confidence)
                .fieldConfidence(fieldConfidence).analysisAvailable(true)
                .analysisStatus("COMPLETED").packagingAvailable(packagingAvailable)
                .warningFields(fieldConfidence.keySet().stream().filter(key -> !prefillable(fieldConfidence.get(key))).toList())
                .warnings(new ArrayList<>()).build();
    }

    private ImageVerificationResponse fallback(String name, String dosage, List<String> warnings) {
        return ImageVerificationResponse.builder().medicineName(name).dosage(dosage).analysisAvailable(false)
                .packagingAvailable(false).decision("MANUAL_VERIFICATION")
                .analysisStatus("MANUAL_FALLBACK")
                .confidence(null).warningFields(List.of("medicineName", "dosage", "expiryDate", "quantity"))
                .warnings(warnings).build();
    }

    private ImageVerificationResponse applySafetyDecision(ImageVerificationResponse response) {
        if (!response.isPackagingAvailable()) {
            response.setDecision("MANUAL_VERIFICATION");
            response.getWarnings().add("Packaging is unavailable or not visible. Manual verification is required.");
            return response;
        }
        if (response.getExpiryDate() == null) {
            response.setDecision("MANUAL_VERIFICATION");
            response.getWarnings().add("Expiry date could not be read. Manual verification is required.");
            return response;
        }
        boolean expired = LocalDate.parse(response.getExpiryDate()).isBefore(LocalDate.now());
        response.setExpiryExpired(expired);
        response.setDecision(expired ? "MANUAL_VERIFICATION" : "CONTINUE");
        if (expired) response.getWarnings().add("The extracted expiry date appears expired. Review it manually; pharmacy verification remains authoritative.");
        return response;
    }

    private ImageVerificationResponse addComparisons(ImageVerificationResponse response, String name, String dosage) {
        response.setMedicineNameMismatch(StringUtils.hasText(name) && StringUtils.hasText(response.getMedicineName())
                && !name.equalsIgnoreCase(response.getMedicineName().trim()));
        response.setDosageMismatch(StringUtils.hasText(dosage) && StringUtils.hasText(response.getDosage())
                && !dosage.equalsIgnoreCase(response.getDosage().trim()));
        if (response.isMedicineNameMismatch()) response.getWarnings().add("Medicine name does not match the supplied value.");
        if (response.isDosageMismatch()) response.getWarnings().add("Dosage does not match the supplied value.");
        return response;
    }

    private void validateImage(MultipartFile image) {
        if (image == null || image.isEmpty()) throw new IllegalArgumentException("An image is required.");
        if (image.getSize() > maxImageSize) throw new IllegalArgumentException("Image exceeds the configured size limit.");
        String type = image.getContentType();
        if (type == null || !type.toLowerCase(Locale.ROOT).startsWith("image/"))
            throw new IllegalArgumentException("Only image files are accepted.");
        try {
            byte[] bytes = image.getBytes();
            boolean signature = (bytes.length >= 3 && bytes[0] == (byte) 0xff && bytes[1] == (byte) 0xd8 && bytes[2] == (byte) 0xff)
                    || (bytes.length >= 8 && bytes[0] == (byte) 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47)
                    || (bytes.length >= 6 && new String(bytes, 0, 6).startsWith("GIF"))
                    || (bytes.length >= 12 && new String(bytes, 8, 4).equals("WEBP"));
            if (!signature) throw new IllegalArgumentException("The uploaded file is not a supported image.");
        } catch (IOException ex) {
            throw new IllegalArgumentException("Unable to read the uploaded image.");
        }
    }

    private static String sanitizeConfigValue(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        if ((trimmed.startsWith("\"") && trimmed.endsWith("\""))
                || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
            trimmed = trimmed.substring(1, trimmed.length() - 1).trim();
        }
        return trimmed;
    }

    private String stripCodeFence(String text) { return text.replaceFirst("^```json\\s*", "").replaceFirst("```\\s*$", "").trim(); }
    private String clean(String value) { return StringUtils.hasText(value) ? value.trim() : null; }
    private String validDate(String value) {
        if (value == null || (!value.matches("\\d{4}-\\d{2}-\\d{2}") && !value.matches("\\d{4}-\\d{2}"))) return null;
        try {
            return value.length() == 7 ? LocalDate.parse(value + "-01").toString() : LocalDate.parse(value).toString();
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }
    private Integer validQuantity(Integer value) { return value != null && value > 0 && value <= 100000 ? value : null; }
    private Double validConfidence(double value) { return value >= 0 && value <= 1 ? value : null; }

    private ImageFieldConfidence readField(JsonNode root, String key) {
        JsonNode node = root.path(key);
        if (node.isMissingNode() || node.isNull()) return null;
        String value = node.isObject() ? clean(node.path("value").asText(null)) : clean(node.asText(null));
        double confidence = node.isObject()
                ? readNumber(node, "confidence", readNumber(root, key + "Confidence", -1))
                : readNumber(root, key + "Confidence", readNumber(root, "overallConfidence", -1));
        Double valid = validConfidence(confidence);
        return value == null && valid == null ? null : ImageFieldConfidence.builder()
                .value(value).confidence(valid).confidenceBand(confidenceBand(valid)).build();
    }

    private double readNumber(JsonNode node, String key, double fallback) {
        JsonNode value = node.path(key);
        return value.isNumber() ? value.asDouble() : fallback;
    }

    private Integer parseInteger(String value) {
        try {
            if (value == null) return null;
            String digits = value.trim();
            return digits.isBlank() ? null : Integer.valueOf(digits);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private boolean prefillable(ImageFieldConfidence field) {
        return field != null && StringUtils.hasText(field.getValue())
                && field.getConfidence() != null && field.getConfidence() >= lowConfidenceThreshold;
    }

    private String valueIfPrefillable(ImageFieldConfidence field) {
        return prefillable(field) ? field.getValue() : null;
    }

    private String confidenceBand(Double confidence) {
        if (confidence == null || confidence < lowConfidenceThreshold) return "LOW";
        return confidence >= highConfidenceThreshold ? "HIGH" : "MEDIUM";
    }

    private Boolean parseBoolean(ImageFieldConfidence field) {
        if (!prefillable(field) || field.getValue() == null) return null;
        if ("true".equalsIgnoreCase(field.getValue())) return true;
        if ("false".equalsIgnoreCase(field.getValue())) return false;
        return null;
    }
}
