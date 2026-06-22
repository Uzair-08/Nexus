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
public class ExecutionResult {

    private boolean success;
    private String summary;
    private List<IntentResult> results;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class IntentResult {
        private String intentType;
        private boolean success;
        private String message;
        private Object data;
    }
}
