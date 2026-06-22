package com.fintech.fraud.dto;

import com.fintech.fraud.enums.AlertStatus;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
public class FraudAlertResponse {
    private Long id;
    private Integer userId;
    private String triggerEvent;
    private String description;
    private Double scoreDelta;
    private AlertStatus status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
