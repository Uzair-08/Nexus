package com.fintech.fraud.controller;

import com.fintech.fraud.dto.FraudAlertResponse;
import com.fintech.fraud.dto.UserRiskProfileResponse;
import com.fintech.fraud.service.FraudDetectionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/fraud")
@RequiredArgsConstructor
@Tag(name = "Fraud API", description = "Endpoints for fraud detection and risk management")
public class FraudController {

    private final FraudDetectionService fraudService;

    @Operation(summary = "Get all fraud alerts (Admin)")
    @GetMapping("/alerts")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<FraudAlertResponse>> getAllAlerts() {
        return ResponseEntity.ok(fraudService.getAllAlerts());
    }

    @Operation(summary = "Get fraud alerts for a specific user")
    @GetMapping("/alerts/user/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<FraudAlertResponse>> getUserAlerts(@PathVariable Integer userId) {
        return ResponseEntity.ok(fraudService.getAlertsForUser(userId));
    }

    @Operation(summary = "Get user risk profile")
    @GetMapping("/profile/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserRiskProfileResponse> getUserProfile(@PathVariable Integer userId) {
        return ResponseEntity.ok(fraudService.getUserRiskProfile(userId));
    }

    @Operation(summary = "Update alert status")
    @PatchMapping("/alerts/{alertId}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<FraudAlertResponse> updateAlertStatus(@PathVariable Long alertId, @RequestParam String status) {
        return ResponseEntity.ok(fraudService.updateAlertStatus(alertId, status));
    }

    @Operation(summary = "Manually freeze user")
    @PostMapping("/users/{userId}/freeze")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserRiskProfileResponse> freezeUser(@PathVariable Integer userId) {
        return ResponseEntity.ok(fraudService.manuallyFreezeUser(userId));
    }

    @Operation(summary = "Manually unfreeze user")
    @PostMapping("/users/{userId}/unfreeze")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserRiskProfileResponse> unfreezeUser(@PathVariable Integer userId) {
        return ResponseEntity.ok(fraudService.manuallyUnfreezeUser(userId));
    }
}
