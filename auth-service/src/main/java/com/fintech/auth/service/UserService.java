package com.fintech.auth.service;

import com.fintech.auth.dto.RegisterRequest;
import com.fintech.auth.entity.User;
import org.springframework.security.core.userdetails.UserDetailsService;

public interface UserService extends UserDetailsService {

    User register(RegisterRequest request);
    
    User updateProfile(Integer userId, com.fintech.auth.dto.UpdateProfileRequest request);
    
    User getUserById(Integer id);
    
    com.fintech.auth.dto.UserSearchResponse searchUser(String query);
}
