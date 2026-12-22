package com.medicycle.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public class WorkAssistantRequest {
    public record Turn(@NotBlank @Size(max = 1200) String question,
                       @NotBlank @Size(max = 4000) String answer) {}

    @Valid
    @Size(max = 3)
    private List<@NotNull Turn> history = List.of();

    public List<Turn> getHistory() {
        return history;
    }

    public void setHistory(List<Turn> history) {
        this.history = history == null ? List.of() : history;
    }

    @NotBlank
    @Size(max = 1200)
    private String message;

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
