package com.fintech.auth.service.impl;

import com.fintech.auth.dto.RegisterRequest;
import com.fintech.auth.entity.User;
import com.fintech.auth.enums.UserRole;
import com.fintech.auth.repository.UserRepository;
import com.fintech.auth.service.UserService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final MessageSource messageSource;

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        log.debug("AUTH_LOOKUP | email={}", username);
        return userRepository.findByEmail(username)
                .orElseThrow(() -> {
                    log.warn("AUTH_LOOKUP FAILED | reason=USER_NOT_FOUND | email={}", username);
                    return new UsernameNotFoundException(
                            messageSource.getMessage("error.user.lookup.not.found", new Object[]{username}, Locale.getDefault()));
                });
    }

    @Override
    @Transactional
    public User register(RegisterRequest request) {
        log.info("REGISTER BEGIN | email={} | fullName={}", request.getEmail(), request.getFullName());

        if (userRepository.existsByEmail(request.getEmail())) {
            log.warn("REGISTER REJECTED | reason=DUPLICATE_EMAIL | email={}", request.getEmail());
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.email.already.registered", new Object[]{request.getEmail()}, Locale.getDefault()));
        }

        User user = userRepository.save(User.builder()
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName())
                .role(UserRole.USER)
                .active(true)
                .build());

        log.info("REGISTER OK | userId={} | email={}", user.getId(), user.getEmail());
        return user;
    }

    @Override
    @Transactional
    public User updateProfile(Integer userId, com.fintech.auth.dto.UpdateProfileRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new com.fintech.auth.exception.ResourceNotFoundException("User not found"));

        if (request.getFullName() != null && !request.getFullName().trim().isEmpty()) {
            user.setFullName(request.getFullName().trim());
        }

        if (request.getNewPassword() != null && !request.getNewPassword().isEmpty()) {
            if (request.getOldPassword() == null || !passwordEncoder.matches(request.getOldPassword(), user.getPassword())) {
                throw new IllegalArgumentException("Invalid old password");
            }
            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        }

        return userRepository.save(user);
    }
    @Override
    @Transactional(readOnly = true)
    public com.fintech.auth.dto.UserSearchResponse searchUser(String query) {
        if (query != null) {
            query = query.trim();
        }
        User user = null;
        if (query.contains("@")) {
            user = userRepository.findByEmail(query).orElse(null);
        } else {
            try {
                user = userRepository.findById(Integer.parseInt(query)).orElse(null);
            } catch (NumberFormatException e) {
                user = userRepository.findFirstByFullNameContainingIgnoreCase(query).orElse(null);
            }
        }
        
        if (user != null) {
            return new com.fintech.auth.dto.UserSearchResponse(user.getId(), user.getEmail(), user.getFullName());
        }
        
        throw new RuntimeException("User not found");
    }

    @Override
    public User getUserById(Integer id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }
}
