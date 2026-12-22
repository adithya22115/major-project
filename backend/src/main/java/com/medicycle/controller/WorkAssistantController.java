package com.medicycle.controller;

import com.medicycle.dto.request.WorkAssistantRequest;
import com.medicycle.dto.response.WorkAssistantResponse;
import com.medicycle.security.UserPrincipal;
import com.medicycle.service.WorkAssistantService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/work-assistant")
public class WorkAssistantController {
    private final WorkAssistantService service;

    public WorkAssistantController(WorkAssistantService service) {
        this.service = service;
    }

    @PostMapping("/chat")
    public ResponseEntity<WorkAssistantResponse> chat(
            @Valid @RequestBody WorkAssistantRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String role = principal.getAuthorities().stream()
            .findFirst()
            .map(authority -> authority.getAuthority())
            .orElse(null);
        if (role == null) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }

        role = role
            .replaceFirst("^ROLE_", "");
        return ResponseEntity.ok(new WorkAssistantResponse(service.answer(role, request.getMessage(), request.getHistory())));
    }
}
