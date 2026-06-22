package com.fintech.trade.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ArbitrateRequest {

    @NotBlank(message = "Resolution is required")
    private String resolution;

    @NotBlank(message = "Action is required (RELEASE_TO_BUYER, REFUND_TO_SELLER, SPLIT)")
    private String action;
}
