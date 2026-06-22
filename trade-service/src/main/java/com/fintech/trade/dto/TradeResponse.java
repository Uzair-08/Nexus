package com.fintech.trade.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Schema(description = "Trade offer details")
public class TradeResponse {

    private Integer id;
    private Integer sellerId;
    private Integer buyerId;
    private String sellCurrency;
    private String buyCurrency;
    private BigDecimal sellAmount;
    private BigDecimal remainingAmount;
    private BigDecimal buyAmount;
    private BigDecimal exchangeRate;
    private String state;
    @Schema(description = "DIRECT or ESCROW")
    private String tradeType;
    private Boolean allowPartialFill;
    private LocalDateTime expiresAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String paymentDetails;
    private List<TradeFillResponse> fills;
}

