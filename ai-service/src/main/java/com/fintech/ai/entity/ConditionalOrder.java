package com.fintech.ai.entity;

import com.fintech.ai.enums.OrderCondition;
import com.fintech.ai.enums.OrderStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "conditional_orders")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ConditionalOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "user_id", nullable = false)
    private Integer userId;

    @Column(name = "sell_currency", nullable = false)
    private String sellCurrency;

    @Column(name = "buy_currency", nullable = false)
    private String buyCurrency;

    @Column(name = "target_rate", nullable = false, precision = 30, scale = 18)
    private BigDecimal targetRate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderCondition condition;

    @Column(nullable = false, precision = 30, scale = 8)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OrderStatus status;

    @Column(name = "expires_at")
    private LocalDateTime expiresAt;

    @Column(name = "triggered_at")
    private LocalDateTime triggeredAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
