package com.fintech.auth.dto;

import lombok.Data;
import java.time.LocalDateTime;

@Data
public class UserResponse {

    private Integer id;
    private String email;
    private String fullName;
    private String role;
    private String kycStatus;
    private Boolean twoFactorEnabled;
    private LocalDateTime createdAt;
}
