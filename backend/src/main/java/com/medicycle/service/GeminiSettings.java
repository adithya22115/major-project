package com.medicycle.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/** A dedicated Gemini key always travels to Google's endpoint with its own model. */
@Component
final class GeminiSettings {
    static final String CHAT_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

    private final String key;
    private final String model;

    GeminiSettings(@Value("${GEMINI_API_KEY:}") String key,
                   @Value("${GEMINI_MODEL:gemini-helium}") String model) {
        this.key = key.trim();
        this.model = model.trim();
    }

    static void configureChat(ObjectNode request, String endpoint, String model, int tokenLimit) {
        request.put("model", model);
        request.put("max_tokens", tokenLimit);
        // Helium's default thinking can consume the entire short-answer budget before
        // emitting any text. Other models and providers have different option sets.
        if (CHAT_URL.equals(endpoint) && "gemini-helium".equals(model)) {
            request.put("reasoning_effort", "minimal");
        }
    }

    String keyOr(String configured) {
        return StringUtils.hasText(key) ? key : configured;
    }

    String urlOr(String configured) {
        return StringUtils.hasText(key) ? CHAT_URL : configured;
    }

    String modelOr(String configured) {
        return StringUtils.hasText(key) ? model : configured;
    }
}
