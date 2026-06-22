package com.fintech.trade.dto;

import com.fintech.trade.enums.Currency;
import com.fintech.trade.enums.TradeType;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Schema(description = "Request body to create a new trade offer")
public class CreateTradeRequest {

    @NotNull
    @Schema(description = "Currency the seller is offering")
    private Currency sellCurrency;

    @NotNull
    @Schema(description = "Currency the seller wants in exchange")
    private Currency buyCurrency;

    @NotNull
    @DecimalMin("0.00000001")
    @Schema(description = "Amount of sellCurrency being offered")
    private BigDecimal sellAmount;

    @NotNull
    @DecimalMin("0.00000001")
    @Schema(description = "Exchange rate: how many buyCurrency per 1 sellCurrency")
    private BigDecimal exchangeRate;

    @Schema(description = "Hours until this offer expires (default 48)")
    private Integer expirationHours;

    @Schema(description = "Whether partial fills are allowed (DIRECT trades only)")
    private Boolean allowPartialFill;

    @NotNull
    @Schema(description = "DIRECT = wallet-to-wallet instant trade. ESCROW = external payment with escrow protection.")
    private TradeType tradeType = TradeType.DIRECT;

    @Schema(description = "Payment instructions (required for ESCROW trades, e.g. bank details)")
    private String paymentDetails;
}

