package com.medicycle;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medicycle.entity.User;
import com.medicycle.repository.UserRepository;
import com.medicycle.repository.PasswordResetTokenRepository;
import com.medicycle.security.TwoFactorService;
import com.medicycle.service.EmailService;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:account-flow;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Transactional
class AccountWorkflowIntegrationTest {
    private static final String EMAIL = "application@example.test";
    private static final String NAME = "Test Applicant";
    private static final String PASSWORD = "Fixture-Only-234";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired PasswordResetTokenRepository resetTokens;
    @Autowired TwoFactorService twoFactor;
    @MockitoBean EmailService mail;

    private JsonNode submit(String action, Map<String, String> fields) throws Exception {
        String body = mvc.perform(post("/api/auth/" + action).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(fields)))
                .andExpect(status().is2xxSuccessful()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    private void register(String role) throws Exception {
        submit("register", Map.of("name", NAME, "email", EMAIL, "password", PASSWORD, "role", role));
    }

    @Test
    void workAssistantUsesSignedInRoleAndAcceptsOnlyRecentTurns() throws Exception {
        register("RECIPIENT");
        JsonNode login = submit("login", Map.of("email", EMAIL, "password", PASSWORD));
        String authorization = "Bearer " + login.get("token").asText();
        var previous = Map.of("question", "How do I request medicine?", "answer", "Open Medicine Pool.");
        var chat = Map.of("message", "hi", "history", java.util.List.of(previous));
        String body = mvc.perform(post("/api/work-assistant/chat").header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(chat)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String answer = json.readTree(body).get("answer").asText();
        assertTrue(answer.startsWith("Hi!"));
        assertTrue(answer.contains("tracking a request"));
        var longChat = Map.of("message", "hi", "history", java.util.Collections.nCopies(4, previous));
        mvc.perform(post("/api/work-assistant/chat").header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(longChat)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void pharmacyEmailConfirmationKeepsApplicationPending() throws Exception {
        register("PHARMACY");
        clearInvocations(mail);
        submit("resend-verification", Map.of("email", EMAIL));
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendVerificationEmail(eq(EMAIL), eq(NAME), link.capture());
        mvc.perform(get("/api/auth/verify").param("token", link.getValue())).andExpect(status().isOk());
        assertFalse(users.findByEmail(EMAIL).orElseThrow().isVerified());
        JsonNode login = submit("login", Map.of("email", EMAIL, "password", PASSWORD));
        mvc.perform(get("/api/pharmacy-verification/me").header("Authorization", "Bearer " + login.get("token").asText()))
                .andExpect(status().isNoContent());
    }

    @Test
    void missingSenderRejectsRequestWithoutCreatingOrReplacingLinks() throws Exception {
        register("DONOR");
        when(mail.isConfigured()).thenReturn(true);
        submit("forgot-password", Map.of("email", EMAIL));
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendPasswordResetEmail(eq(EMAIL), eq(NAME), link.capture());
        long count = resetTokens.count();
        clearInvocations(mail);
        when(mail.isConfigured()).thenReturn(false);
        for (String address : new String[]{EMAIL, "unregistered@example.test"}) {
            mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsBytes(Map.of("email", address))))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.message").value("Password reset emails are temporarily unavailable. Please try again later."));
        }
        assertEquals(count, resetTokens.count());
        assertTrue(resetTokens.findByToken(link.getValue()).orElseThrow().isValid());
        verify(mail, never()).sendPasswordResetEmail(anyString(), anyString(), anyString());
    }

    @Test
    void configuredSenderAcknowledgesRequestsWithoutConfirmingDelivery() throws Exception {
        register("DONOR");
        when(mail.isConfigured()).thenReturn(true);
        for (String address : new String[]{"unregistered@example.test", EMAIL}) {
            mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsBytes(Map.of("email", address))))
                    .andExpect(status().isAccepted())
                    .andExpect(jsonPath("$.message").value("Request received. If the address is registered, check your inbox for a password reset link."));
        }
        verify(mail, times(1)).sendPasswordResetEmail(anyString(), anyString(), anyString());
    }

    @Test
    void passwordResetLoginAndSessionRenewal() throws Exception {
        register("DONOR");
        when(mail.isConfigured()).thenReturn(true);
        submit("forgot-password", Map.of("email", EMAIL));
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendPasswordResetEmail(eq(EMAIL), eq(NAME), link.capture());
        String updated = "Updated-Fixture-529";
        submit("reset-password", Map.of("token", link.getValue(), "newPassword", updated));
        JsonNode login = submit("login", Map.of("email", EMAIL, "password", updated));
        JsonNode session = submit("refresh", Map.of("refreshToken", login.get("refreshToken").asText()));
        mvc.perform(get("/api/users/profile").header("Authorization", "Bearer " + session.get("token").asText()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("DONOR"));
    }

    @Test
    void authenticatorSignInCompletesWithTestAccount() throws Exception {
        register("RECIPIENT");
        User user = users.findByEmail(EMAIL).orElseThrow();
        String secret = twoFactor.generateSecret();
        user.setIsTwoFactorEnabled(true);
        user.setTwoFactorSecret(secret);
        users.saveAndFlush(user);
        JsonNode step = submit("login", Map.of("email", EMAIL, "password", PASSWORD));
        assertTrue(step.get("twoFactorRequired").asBoolean());
        String code = new DefaultCodeGenerator().generate(secret, Instant.now().getEpochSecond() / 30);
        JsonNode result = submit("verify-2fa", Map.of("email", EMAIL, "code", code));
        assertEquals("RECIPIENT", result.get("role").asText());
        assertFalse(result.get("twoFactorRequired").asBoolean());
    }
}
