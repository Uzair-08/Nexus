package com.fintech.auth.dto;

import lombok.Data;

@Data
public class VerifyOtpRequest {
    private String otpCode;
}
