package com.fintech.ai.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.List;

@Data
public class ExecuteRequest {

    @NotNull(message = "Intents list is required")
    private List<ParsedIntent> intents;
}
