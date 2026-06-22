package com.fintech.ai.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntentResponse {

    private String message;
    private List<ParsedIntent> intents;
    private boolean requiresConfirmation;
}
