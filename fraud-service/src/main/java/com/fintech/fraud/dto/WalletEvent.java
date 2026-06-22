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
public class WalletEvent {
    private Integer walletId;
    private Integer userId;
    private String eventType;
    private BigDecimal amount;
    private String currency;
    private LocalDateTime timestamp;
}
