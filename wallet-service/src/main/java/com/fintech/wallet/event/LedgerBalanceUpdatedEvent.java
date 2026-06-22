package com.fintech.wallet.event;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LedgerBalanceUpdatedEvent {
    private String referenceId;
    private Integer walletId;
    private BigDecimal balanceAfter;
}
