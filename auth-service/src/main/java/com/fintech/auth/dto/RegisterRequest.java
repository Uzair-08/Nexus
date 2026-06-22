package com.fintech.auth.dto;

import jakarta.validation.constraints.*;
import lombok.Data;

@Data
public class RegisterRequest {

    @NotBlank(message = "{validation.fullname.required}")
    private String fullName;

    @NotBlank
    @Email(message = "{validation.email.invalid}")
    private String email;

    @NotBlank
    @Size(min = 6, message = "{validation.password.min.size}")
    private String password;
}
