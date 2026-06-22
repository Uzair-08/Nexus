package com.fintech.auth.dto;

import lombok.*;

@Data
@AllArgsConstructor
@Builder
public class AuthResponse {

    private String token;
    private UserResponse user;
    
    @Builder.Default
    private Boolean requiresOtp = false;
    
    private String tempToken;
}
