package com.fintech.wallet.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class WalletResponse {

    private Integer id;
    private Integer userId;
    private String currency;
    private BigDecimal availableBalance;
    private Boolean systemWallet;
    private Boolean active;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}

