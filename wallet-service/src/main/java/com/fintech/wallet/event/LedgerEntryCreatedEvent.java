package com.fintech.wallet.event;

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
public class LedgerEntryCreatedEvent {
    private String referenceId;
    private Integer walletId;
    private Integer tradeId;
    private String entryType; // DEBIT or CREDIT
    private BigDecimal amount;
    private LocalDateTime createdAt;
}
