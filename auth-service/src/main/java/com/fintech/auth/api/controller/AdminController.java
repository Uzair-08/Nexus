package com.fintech.auth.api.controller;

import com.fintech.auth.entity.User;
import com.fintech.auth.enums.UserRole;
import com.fintech.auth.exception.ResourceNotFoundException;
import com.fintech.auth.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/auth/admin")
@RequiredArgsConstructor
@Tag(name = "Admin", description = "Admin specific platform operations")
public class AdminController {

    private final UserRepository userRepository;
    private final MessageSource messageSource;

    @GetMapping("/metrics/users")
    @Operation(summary = "Get total registered users")
    public ResponseEntity<Map<String, Long>> getTotalUsers() {
        long count = userRepository.count();
        return ResponseEntity.ok(Map.of("totalRegisteredUsers", count));
    }

    @PostMapping("/users/{userId}/promote")
    @Operation(summary = "Promote a user to ADMIN role")
    public ResponseEntity<Map<String, String>> promoteUser(@PathVariable Integer userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.user.not.found.by.id", new Object[]{userId}, Locale.getDefault())));

        user.setRole(UserRole.ADMIN);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", messageSource.getMessage("success.user.promoted", new Object[]{user.getEmail()}, Locale.getDefault()),
                "status", "SUCCESS"
        ));
    }

    @PostMapping("/users/{userId}/kyc-approve")
    @Operation(summary = "Approve a user's KYC")
    public ResponseEntity<Map<String, String>> approveKyc(@PathVariable Integer userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        user.setKycStatus(com.fintech.auth.enums.KycStatus.VERIFIED);
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", "KYC Approved for " + user.getEmail(),
                "status", "SUCCESS"
        ));
    }

    @GetMapping("/kyc/pending")
    @Operation(summary = "Get all users with pending KYC")
    public ResponseEntity<java.util.List<User>> getPendingKyc() {
        return ResponseEntity.ok(userRepository.findByKycStatus(com.fintech.auth.enums.KycStatus.PENDING));
    }

    @PostMapping("/users/{userId}/kyc-reject")
    @Operation(summary = "Reject a user's KYC")
    public ResponseEntity<Map<String, String>> rejectKyc(@PathVariable Integer userId, @RequestBody(required = false) Map<String, String> body) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        user.setKycStatus(com.fintech.auth.enums.KycStatus.NONE);
        
        String reason = (body != null && body.containsKey("reason")) ? body.get("reason") : null;
        if (reason != null && !reason.trim().isEmpty()) {
            user.setKycRejectionReason(reason);
        } else {
            user.setKycRejectionReason("Your KYC document was rejected. Please upload a clearer image.");
        }
        
        userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", "KYC Rejected for " + user.getEmail(),
                "status", "SUCCESS"
        ));
    }
}
