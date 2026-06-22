package com.fintech.auth.config;

import com.fintech.auth.constants.AuthConstants;
import com.fintech.auth.entity.User;
import com.fintech.auth.enums.UserRole;
import com.fintech.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        log.warn("=== ddl-auto=create is set. Change to 'update' in application.yml after first clean run! ===");
        userRepository.findByEmail(AuthConstants.SYSTEM_EMAIL)
                .orElseGet(() -> {
                    User system = userRepository.save(User.builder()
                            .email(AuthConstants.SYSTEM_EMAIL)
                            .password(passwordEncoder.encode(AuthConstants.SYSTEM_PASSWORD))
                            .fullName(AuthConstants.SYSTEM_FULL_NAME)
                            .role(UserRole.SYSTEM)
                            .active(true)
                            .build());
                    log.info("INIT | Created SYSTEM user | id={}", system.getId());
                    return system;
                });
        userRepository.findByEmail("admin@fintech.com")
                .orElseGet(() -> {
                    User admin = userRepository.save(User.builder()
                            .email("admin@fintech.com")
                            .password(passwordEncoder.encode("Admin@123"))
                            .fullName("System Administrator")
                            .role(UserRole.ADMIN)
                            .active(true)
                            .build());
                    log.info("INIT | Created ADMIN user | id={}", admin.getId());
                    return admin;
                });

        log.info("=== Auth Service initialization complete ===");
    }
}
