package com.fintech.auth.dto;

import lombok.Data;

@Data
public class UpdateProfileRequest {
    private String fullName;
    private String oldPassword;
    private String newPassword;
}
