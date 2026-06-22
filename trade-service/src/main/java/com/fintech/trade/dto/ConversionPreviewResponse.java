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
public class ConversionPreviewResponse {
    private String fromCurrency;
    private String toCurrency;
    private BigDecimal rate;
    private BigDecimal expectedAmount;
}
