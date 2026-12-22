package com.medicycle.service;

import com.google.api.services.gmail.Gmail;
import com.google.api.services.gmail.model.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailServiceTest {
    private final EmailService sender = spy(new EmailService());

    @BeforeEach
    void configureSender() {
        ReflectionTestUtils.setField(sender, "baseUrl", "https://app.example.test/");
        ReflectionTestUtils.setField(sender, "fromEmail", "sender@example.test");
        ReflectionTestUtils.setField(sender, "gmailClientId", "fixture-client");
        ReflectionTestUtils.setField(sender, "gmailClientSecret", "fixture-secret");
        ReflectionTestUtils.setField(sender, "gmailRefreshToken", "fixture-refresh");
    }

    @ParameterizedTest
    @ValueSource(strings = {"fromEmail", "gmailClientId", "gmailClientSecret", "gmailRefreshToken"})
    void missingSettingDisablesDelivery(String field) throws Exception {
        ReflectionTestUtils.setField(sender, field, "  ");
        assertFalse(sender.isConfigured());
        sender.sendPasswordResetEmail("recipient@example.test", "Test", "fixture-link");
        verify(sender, never()).createGmailClient();
    }

    @Test
    void resetMessageUsesFrontendUrlAndGmailSender() throws Exception {
        Gmail gmail = mock(Gmail.class, RETURNS_DEEP_STUBS);
        doReturn(gmail).when(sender).createGmailClient();
        assertTrue(sender.isConfigured());
        sender.sendPasswordResetEmail("recipient@example.test", "Test", "fixture-link");

        MimeMessage message = capturedMessage(gmail);
        assertEquals("sender@example.test", message.getFrom()[0].toString());
        assertEquals("recipient@example.test", message.getAllRecipients()[0].toString());
        assertEquals("Reset your MediCycle password", message.getSubject());
        assertTrue(message.getContent().toString().contains("https://app.example.test/reset-password?token=fixture-link"));
    }

    @ParameterizedTest
    @CsvSource({
            "ADMIN,admin", "DOCTOR,doctor", "PHARMACY,pharmacy",
            "RECIPIENT,recipient", "DONOR,donor", "DELIVERY_PARTNER,delivery"
    })
    void verificationEmailLinksToRolePortal(String role, String portal) throws Exception {
        for (boolean accepted : new boolean[]{true, false}) {
            Gmail gmail = mock(Gmail.class, RETURNS_DEEP_STUBS);
            doReturn(gmail).when(sender).createGmailClient();
            sender.sendAccountVerificationStatusEmail("recipient@example.test", "Test", role, accepted, "");
            String body = capturedMessage(gmail).getContent().toString();
            assertTrue(body.contains("https://app.example.test/" + portal + "/login"));
        }
    }

    private MimeMessage capturedMessage(Gmail gmail) throws Exception {
        ArgumentCaptor<Message> raw = ArgumentCaptor.forClass(Message.class);
        verify(gmail.users().messages()).send(eq("me"), raw.capture());
        byte[] bytes = Base64.getUrlDecoder().decode(raw.getValue().getRaw());
        return new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(bytes));
    }
}
