package com.fintech.wallet.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class WithdrawRequest {

    @NotNull
    @Positive(message = "{validation.amount.positive}")
    private BigDecimal amount;
}
