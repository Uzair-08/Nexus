package com.fintech.auth.service.impl;

import com.fintech.auth.dto.RegisterRequest;
import com.fintech.auth.entity.User;
import com.fintech.auth.enums.UserRole;
import com.fintech.auth.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private UserServiceImpl userService;

    private RegisterRequest validRequest;

    @BeforeEach
    void setUp() {
        validRequest = new RegisterRequest();
        validRequest.setFullName("Alice Johnson");
        validRequest.setEmail("alice@example.com");
        validRequest.setPassword("alice123");
    }

    @Test
    @DisplayName("register - success - creates user with hashed password")
    void register_success() {
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false);
        when(passwordEncoder.encode("alice123")).thenReturn("$2a$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(1);
            return u;
        });

        User result = userService.register(validRequest);

        assertNotNull(result);
        assertEquals(1, result.getId());
        assertEquals("alice@example.com", result.getEmail());
        assertEquals(UserRole.USER, result.getRole());
        assertEquals("$2a$hashed", result.getPassword());
        verify(userRepository).save(any(User.class));
    }

    @Test
    @DisplayName("register - duplicate email - throws IllegalArgumentException")
    void register_duplicateEmail_throws() {
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> userService.register(validRequest));
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("loadUserByUsername - user not found - throws UsernameNotFoundException")
    void loadUserByUsername_notFound_throws() {
        when(userRepository.findByEmail("unknown@test.com")).thenReturn(Optional.empty());

        assertThrows(UsernameNotFoundException.class, () -> userService.loadUserByUsername("unknown@test.com"));
    }

    @Test
    @DisplayName("loadUserByUsername - success - returns user")
    void loadUserByUsername_success() {
        User user = User.builder().id(1).email("alice@example.com").role(UserRole.USER).build();
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));

        var result = userService.loadUserByUsername("alice@example.com");

        assertEquals("alice@example.com", result.getUsername());
    }
}
