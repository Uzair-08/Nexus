package com.fintech.trade.dto.events;

import com.fintech.trade.enums.Currency;
import com.fintech.trade.enums.TradeType;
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
    private Currency fromCurrency;
    private Currency toCurrency;
    private BigDecimal fromAmount;
    private BigDecimal toAmount;
    private TradeType tradeType;
    private LocalDateTime settlementTimestamp;
}
