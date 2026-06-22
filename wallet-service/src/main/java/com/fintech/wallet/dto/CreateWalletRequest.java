package com.fintech.wallet.dto;

import com.fintech.wallet.enums.Currency;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class CreateWalletRequest {

    @NotNull(message = "{validation.currency.required}")
    private Currency currency;
}
