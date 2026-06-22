package com.fintech.auth.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class Login2faRequest {
    @NotBlank
    private String tempToken;
    
    @NotBlank
    private String otpCode;
}
