package com.fintech.trade.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class TradeFillResponse {

    private Integer id;
    private Integer buyerId;
    private BigDecimal fillAmount;
    private BigDecimal buyAmountPaid;
    private LocalDateTime createdAt;
}
