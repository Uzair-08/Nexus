package com.fintech.auth.dto;

import lombok.Data;

@Data
public class UserResponse {

    private Integer id;
    private String email;
    private String fullName;
    private String role;
}
