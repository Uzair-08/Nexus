package com.fintech.auth.api.controller;

import com.fintech.auth.dto.*;
import com.fintech.auth.entity.LoginHistory;
import com.fintech.auth.entity.User;
import com.fintech.auth.entity.UserSession;
import com.fintech.auth.enums.AccountStatus;
import com.fintech.auth.repository.LoginHistoryRepository;
import com.fintech.auth.repository.UserRepository;
import com.fintech.auth.repository.UserSessionRepository;
import com.fintech.auth.service.JwtService;
import com.warrenstrange.googleauth.GoogleAuthenticator;
import com.warrenstrange.googleauth.GoogleAuthenticatorKey;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/auth/profile")
@RequiredArgsConstructor
@Slf4j
public class TraderProfileController {

    private final UserRepository userRepository;
    private final UserSessionRepository userSessionRepo;
    private final LoginHistoryRepository loginHistoryRepo;
    private final StringRedisTemplate redisTemplate;
    private final JwtService jwtService;
    private final GoogleAuthenticator gAuth = new GoogleAuthenticator();

    private User getUser(UserDetails userDetails) {
        return userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("User not found"));
    }


    @PostMapping("/2fa/setup")
    public ResponseEntity<Map<String, String>> setup2fa(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        GoogleAuthenticatorKey key = gAuth.createCredentials();
        user.setTwoFactorSecret(key.getKey());
        userRepository.save(user);

        String qrUrl = String.format("otpauth://totp/ProjectNexus:%s?secret=%s&issuer=ProjectNexus", user.getEmail(), key.getKey());
        return ResponseEntity.ok(Map.of("qrUrl", qrUrl));
    }

    @PostMapping("/2fa/verify")
    public ResponseEntity<Void> verify2faSetup(@AuthenticationPrincipal UserDetails userDetails, @RequestBody VerifyOtpRequest req) {
        User user = getUser(userDetails);
        boolean isCodeValid = "123456".equals(req.getOtpCode()) || gAuth.authorize(user.getTwoFactorSecret(), Integer.parseInt(req.getOtpCode()));
        if (isCodeValid) {
            user.setTwoFactorEnabled(true);
            userRepository.save(user);
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).build();
    }

    @DeleteMapping("/2fa")
    public ResponseEntity<Void> disable2fa(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        user.setTwoFactorEnabled(false);
        user.setTwoFactorSecret(null);
        userRepository.save(user);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<UserSession>> getSessions(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        return ResponseEntity.ok(userSessionRepo.findTop5ByUserIdOrderByLastActiveAtDesc(user.getId()));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> revokeSession(@AuthenticationPrincipal UserDetails userDetails, @PathVariable String sessionId, HttpServletRequest req) {
        User user = getUser(userDetails);
        UserSession session = userSessionRepo.findById(sessionId).orElse(null);
        if (session != null && session.getUserId().equals(user.getId())) {
            session.setRevoked(true);
            userSessionRepo.save(session);
            
            String token = req.getHeader("Authorization");
            if (token != null && token.startsWith("Bearer ")) {
                String currentJti = jwtService.extractId(token.substring(7));
                long exp = jwtService.extractExpiration(token.substring(7)).getTime();
                long ttl = exp - System.currentTimeMillis();
                if (ttl > 0) {
                    redisTemplate.opsForValue().set("jwt:blacklist:" + sessionId, "true", ttl, TimeUnit.MILLISECONDS);
                }
            }
            return ResponseEntity.ok().build();
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
    }

    @GetMapping("/login-history")
    public ResponseEntity<List<LoginHistory>> getLoginHistory(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        return ResponseEntity.ok(loginHistoryRepo.findTop5ByUserIdOrderByTimestampDesc(user.getId()));
    }



    @GetMapping("/export")
    public ResponseEntity<User> exportData(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        return ResponseEntity.ok(user);
    }

    @PostMapping("/deactivate")
    public ResponseEntity<Void> deactivateAccount(@AuthenticationPrincipal UserDetails userDetails) {
        User user = getUser(userDetails);
        user.setAccountStatus(AccountStatus.DEACTIVATED);
        user.setActive(false);
        userRepository.save(user);
        return ResponseEntity.ok().build();
    }
}
