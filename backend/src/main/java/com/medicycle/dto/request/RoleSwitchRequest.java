package com.medicycle.dto.request;

import com.medicycle.enums.RoleType;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class RoleSwitchRequest {
    @NotNull(message = "Target role is required")
    private RoleType role;

    private Boolean verified;
}
