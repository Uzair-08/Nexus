package com.fintech.fraud.entity;

import com.fintech.fraud.enums.RiskLevel;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_risk_profiles")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserRiskProfile {

    @Id
    @Column(nullable = false, unique = true)
    private Integer userId;

    @Column(nullable = false)
    @Builder.Default
    private Double riskScore = 0.0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private RiskLevel riskLevel = RiskLevel.LOW;

    @Column(nullable = false)
    @Builder.Default
    private Integer totalAlerts = 0;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isFrozen = false;

    @Column(nullable = false)
    @Builder.Default
    private BigDecimal lifetimeVolume = BigDecimal.ZERO;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    private LocalDateTime updatedAt;
}
