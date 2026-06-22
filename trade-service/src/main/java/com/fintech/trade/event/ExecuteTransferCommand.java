package com.fintech.trade.event;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExecuteTransferCommand {
    private String referenceId;
    private Integer fromWalletId;
    private Integer toWalletId;
    private BigDecimal amount;
    private Integer tradeId;
    private String description;
}
