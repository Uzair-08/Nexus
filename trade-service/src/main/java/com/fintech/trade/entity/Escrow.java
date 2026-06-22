package com.fintech.trade.entity;

import com.fintech.trade.enums.Currency;
import com.fintech.trade.enums.EscrowState;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "escrows")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Escrow {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "trade_id", nullable = false)
    private Integer tradeId;

    @Column(name = "seller_id", nullable = false)
    private Integer sellerId;

    @Column(name = "buyer_id", nullable = false)
    private Integer buyerId;

    @Column(name = "escrow_sell_wallet_id")
    private Integer escrowSellWalletId;

    @Column(name = "escrow_buy_wallet_id")
    private Integer escrowBuyWalletId;

    @Column(name = "seller_amount", nullable = false, precision = 30, scale = 8)
    private BigDecimal sellerAmount;

    @Column(name = "buyer_amount", nullable = false, precision = 30, scale = 8)
    private BigDecimal buyerAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "sell_currency", nullable = false)
    private Currency sellCurrency;

    @Enumerated(EnumType.STRING)
    @Column(name = "buy_currency", nullable = false)
    private Currency buyCurrency;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EscrowState state;

    @Column(name = "dispute_reason", length = 1000)
    private String disputeReason;

    @Column(name = "dispute_evidence", length = 2000)
    private String disputeEvidence;

    @Column(name = "disputed_by")
    private Integer disputedBy;

    @Column(name = "resolved_by")
    private Integer resolvedBy;

    @Column(name = "resolution", length = 1000)
    private String resolution;

    @Column(name = "resolution_action")
    private String resolutionAction;

    @Column(name = "payment_details", length = 1000)
    private String paymentDetails;

    @Column(name = "expires_at")
    private LocalDateTime expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        createdAt = updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
