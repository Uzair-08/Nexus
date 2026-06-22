package com.fintech.trade.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class PartialAcceptRequest {

    @NotNull(message = "{validation.fill.amount.required}")
    @DecimalMin(value = "0.00000001", message = "{validation.fill.amount.positive}")
    private BigDecimal fillAmount;
}
