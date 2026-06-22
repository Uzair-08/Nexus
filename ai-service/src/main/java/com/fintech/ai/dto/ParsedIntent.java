package com.fintech.ai.dto;

import com.fintech.ai.enums.IntentType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ParsedIntent {

    private IntentType type;
    private String description;

    // Transfer
    private String recipientEmail;
    private Integer recipientId;

    // Trade / Convert / Conditional
    private String sellCurrency;
    private String buyCurrency;
    private BigDecimal amount;
    private BigDecimal exchangeRate;
    private Boolean partialFillsAllowed;
    private Integer expirationHours;

    // Conditional order
    private String condition; // BELOW or ABOVE
    private BigDecimal targetRate;
    private Integer timeframeHours;

    // Wallet
    private String currency;
    private Integer walletId;

    // Trade cancel / Accept
    private Integer tradeId;

    // Navigation
    private String targetPage;

    // Portfolio target currency (e.g. INR when user asks "portfolio in INR")
    private String targetCurrency;

    // Schedules
    private java.util.UUID scheduleId;

    // Ledger queries
    private String queryType;

    // Query
    private Integer limit;

    // Payment (Deposit)
    private String paymentMethod;
    private String paymentDetails;

    // Scheduled transfer
    private String scheduleType;
    private String startAt;
    private String note;
}
