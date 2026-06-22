package com.fintech.trade.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "trade_fills")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TradeFill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "trade_id", nullable = false)
    private Trade trade;

    @Column(name = "buyer_id", nullable = false)
    private Integer buyerId;

    @Column(name = "fill_amount", nullable = false, precision = 30, scale = 8)
    private BigDecimal fillAmount;

    @Column(name = "buy_amount_paid", nullable = false, precision = 30, scale = 8)
    private BigDecimal buyAmountPaid;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
