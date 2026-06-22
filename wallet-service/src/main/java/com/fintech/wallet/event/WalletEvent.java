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
public class WalletEvent {
    private Integer userId;
    private String eventType;
    private BigDecimal amount;
    private String currency;
}
