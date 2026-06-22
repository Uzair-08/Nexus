package com.fintech.fraud.dto;

import com.fintech.fraud.enums.RiskLevel;
import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
public class UserRiskProfileResponse {
    private Integer userId;
    private Double riskScore;
    private RiskLevel riskLevel;
    private Integer totalAlerts;
    private Boolean isFrozen;
    private BigDecimal lifetimeVolume;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
