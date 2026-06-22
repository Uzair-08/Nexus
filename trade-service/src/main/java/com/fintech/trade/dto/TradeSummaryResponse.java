package com.fintech.trade.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TradeSummaryResponse {
    private long activeTradesCount;
    private long pendingEscrowCount;
    private BigDecimal thirtyDayVolumeUsd;
}
