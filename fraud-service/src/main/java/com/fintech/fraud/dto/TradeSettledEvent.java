package com.fintech.fraud.dto;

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
public class TradeSettledEvent {
    private Integer tradeId;
    private Integer sellerId;
    private Integer buyerId;
    private BigDecimal tradeRate;
    private String fromCurrency;
    private String toCurrency;
    private BigDecimal fromAmount;
    private BigDecimal toAmount;
    private String tradeType;
    private LocalDateTime settlementTimestamp;
}
