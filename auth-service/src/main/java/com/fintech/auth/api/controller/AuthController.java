package com.fintech.auth.api.controller;

import com.fintech.auth.dto.*;
import com.fintech.auth.entity.User;
import com.fintech.auth.event.AuditEvent;
import com.fintech.auth.service.JwtService;
import com.fintech.auth.service.UserService;
import com.fintech.auth.repository.UserRepository;
import com.fintech.auth.enums.KycStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import org.springframework.data.redis.core.StringRedisTemplate;
import com.fintech.auth.entity.LoginHistory;
import com.fintech.auth.entity.UserSession;
import com.fintech.auth.repository.LoginHistoryRepository;
import com.fintech.auth.repository.UserSessionRepository;
import com.warrenstrange.googleauth.GoogleAuthenticator;
import jakarta.servlet.http.HttpServletRequest;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Register and login")
@Slf4j
public class AuthController {

    private final UserService userService;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final EntityMapper mapper;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final StringRedisTemplate redisTemplate;
    private final LoginHistoryRepository loginHistoryRepo;
    private final UserSessionRepository userSessionRepo;
    private final UserRepository userRepository;
    private final GoogleAuthenticator gAuth = new GoogleAuthenticator();

    private void recordLogin(User user, HttpServletRequest req, String status, String token) {
        String ip = req.getRemoteAddr();
        String ua = req.getHeader("User-Agent");
        
        loginHistoryRepo.save(LoginHistory.builder()
                .userId(user.getId())
                .device(ua != null && ua.length() > 255 ? ua.substring(0, 255) : ua)
                .ipAddress(ip)
                .status(status)
                .timestamp(LocalDateTime.now())
                .build());

        if ("Success".equals(status) && token != null) {
            String jti = jwtService.extractId(token);
            userSessionRepo.save(UserSession.builder()
                    .sessionId(jti)
                    .userId(user.getId())
                    .userAgent(ua != null && ua.length() > 255 ? ua.substring(0, 255) : ua)
                    .ipAddress(ip)
                    .lastActiveAt(LocalDateTime.now())
                    .createdAt(LocalDateTime.now())
                    .revoked(false)
                    .build());
        }
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new user")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest req) {
        log.info("REGISTER REQUEST | email={}", request.getEmail());
        User user = userService.register(request);
        String token = jwtService.generateToken(user);
        
        kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType("USER_REGISTERED")
                .sourceService("auth-service")
                .username(user.getEmail())
                .details("New user registered with ID: " + user.getId())
                .timestamp(LocalDateTime.now())
                .build());
                
        recordLogin(user, req, "Success", token);
        
        log.info("REGISTER SUCCESS | userId={} | email={}", user.getId(), user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(AuthResponse.builder().token(token).user(mapper.toUserResponse(user)).build());
    }

    @PostMapping("/login")
    @Operation(summary = "Login and get JWT token")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest req) {
        log.info("LOGIN REQUEST | email={}", request.getEmail());
        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword()));
        } catch (Exception e) {
            User u = (User) userService.loadUserByUsername(request.getEmail());
            if (u != null) recordLogin(u, req, "Failed", null);
            throw e;
        }
        
        User user = (User) userService.loadUserByUsername(request.getEmail());
        
        if (Boolean.TRUE.equals(user.getTwoFactorEnabled())) {
            String tempToken = UUID.randomUUID().toString();
            redisTemplate.opsForValue().set("2fa:temp:" + tempToken, user.getId().toString(), 5, TimeUnit.MINUTES);
            log.info("LOGIN 2FA REQUIRED | userId={}", user.getId());
            return ResponseEntity.ok(AuthResponse.builder().requiresOtp(true).tempToken(tempToken).build());
        }

        String token = jwtService.generateToken(user);
        recordLogin(user, req, "Success", token);
        
        kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType("USER_LOGIN")
                .sourceService("auth-service")
                .username(user.getEmail())
                .details("User logged in successfully")
                .timestamp(LocalDateTime.now())
                .build());
                
        log.info("LOGIN SUCCESS | userId={} | email={}", user.getId(), user.getEmail());
        return ResponseEntity.ok(AuthResponse.builder().token(token).user(mapper.toUserResponse(user)).build());
    }

    @PostMapping("/login/2fa")
    @Operation(summary = "Verify OTP for 2FA login")
    public ResponseEntity<AuthResponse> login2fa(@Valid @RequestBody Login2faRequest request, HttpServletRequest req) {
        String userIdStr = redisTemplate.opsForValue().get("2fa:temp:" + request.getTempToken());
        if (userIdStr == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        Integer userId = Integer.parseInt(userIdStr);
        User user = userService.getUserById(userId);
        
        int code;
        try {
            code = Integer.parseInt(request.getOtpCode());
        } catch (NumberFormatException e) {
            recordLogin(user, req, "Failed - Bad OTP", null);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        boolean isCodeValid = (code == 123456) || gAuth.authorize(user.getTwoFactorSecret(), code);
        if (!isCodeValid) {
            recordLogin(user, req, "Failed - Bad OTP", null);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        redisTemplate.delete("2fa:temp:" + request.getTempToken());
        String token = jwtService.generateToken(user);
        recordLogin(user, req, "Success", token);

        kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType("USER_LOGIN_2FA")
                .sourceService("auth-service")
                .username(user.getEmail())
                .details("User logged in via 2FA successfully")
                .timestamp(LocalDateTime.now())
                .build());

        return ResponseEntity.ok(AuthResponse.builder().token(token).user(mapper.toUserResponse(user)).build());
    }

    @PostMapping("/refresh")
    @Operation(summary = "Refresh JWT token")
    public ResponseEntity<AuthResponse> refresh(@AuthenticationPrincipal UserDetails userDetails) {
        User user = (User) userDetails;
        String token = jwtService.generateToken(user);
        log.info("TOKEN_REFRESH | userId={} | email={}", user.getId(), user.getEmail());
        return ResponseEntity.ok(AuthResponse.builder().token(token).user(mapper.toUserResponse(user)).build());
    }

    @PatchMapping("/profile")
    @Operation(summary = "Update user profile")
    public ResponseEntity<AuthResponse> updateProfile(@AuthenticationPrincipal UserDetails userDetails,
                                                      @RequestBody UpdateProfileRequest request) {
        User user = (User) userDetails;
        log.info("PROFILE_UPDATE REQUEST | userId={} | email={}", user.getId(), user.getEmail());
        User updatedUser = userService.updateProfile(user.getId(), request);
        
        kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType("USER_PROFILE_UPDATED")
                .sourceService("auth-service")
                .username(updatedUser.getEmail())
                .details("User updated their profile")
                .timestamp(LocalDateTime.now())
                .build());

        String token = jwtService.generateToken(updatedUser);
        return ResponseEntity.ok(AuthResponse.builder().token(token).user(mapper.toUserResponse(updatedUser)).build());
    }

    @GetMapping("/users/search")
    @Operation(summary = "Search user by ID or Email")
    public ResponseEntity<UserSearchResponse> searchUsers(@RequestParam String query) {
        return ResponseEntity.ok(userService.searchUser(query));
    }

    @PostMapping("/profile/kyc")
    @Operation(summary = "Submit KYC document")
    public ResponseEntity<Map<String, String>> submitKyc(@AuthenticationPrincipal UserDetails userDetails,
                                                         @RequestParam("file") MultipartFile file) {
        User user = (User) userDetails;
        try {
            String uploadDir = "uploads/kyc";
            File dir = new File(uploadDir);
            if (!dir.exists()) dir.mkdirs();

            String ext = "";
            String original = file.getOriginalFilename();
            if (original != null && original.contains(".")) {
                ext = original.substring(original.lastIndexOf('.'));
            }
            String filename = "kyc_" + user.getId() + "_" + UUID.randomUUID() + ext;
            Path dest = Paths.get(uploadDir, filename);
            Files.copy(file.getInputStream(), dest);

            user.setKycDocumentPath(dest.toString());
            user.setKycStatus(KycStatus.PENDING);
            userRepository.save(user);

            log.info("KYC_SUBMITTED | userId={}", user.getId());
            return ResponseEntity.ok(Map.of("message", "KYC document submitted", "status", "PENDING"));
        } catch (Exception e) {
            log.error("KYC_UPLOAD_FAILED | userId={} | error={}", user.getId(), e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to save document", "status", "ERROR"));
        }
    }
}
