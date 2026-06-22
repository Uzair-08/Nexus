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
public class ExecuteDepositCommand {
    private Integer walletId;
    private BigDecimal amount;
    private String paymentMethod;
    private String referenceId;
    private LocalDateTime timestamp;
}
