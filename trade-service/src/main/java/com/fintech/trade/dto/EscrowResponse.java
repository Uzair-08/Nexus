package com.fintech.trade.dto;

import com.fintech.trade.enums.EscrowState;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EscrowResponse {

    private Integer id;
    private Integer tradeId;
    private Integer sellerId;
    private Integer buyerId;
    private BigDecimal sellerAmount;
    private BigDecimal buyerAmount;
    private String sellCurrency;
    private String buyCurrency;
    private EscrowState state;
    private String disputeReason;
    private String resolution;
    private String resolutionAction;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
    private String paymentDetails;
}
