package com.fintech.trade.api.controller;

import com.fintech.trade.dto.*;
import com.fintech.trade.model.AuthenticatedUser;
import com.fintech.trade.service.EscrowService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/trades/escrow")
@RequiredArgsConstructor
@Slf4j
public class EscrowController {

    private final EscrowService escrowService;

    @GetMapping("/{tradeId}")
    @Operation(summary = "Get escrow status for a trade")
    public ResponseEntity<EscrowResponse> getEscrow(@PathVariable Integer tradeId) {
        return ResponseEntity.ok(escrowService.getEscrow(tradeId));
    }

    @PostMapping("/{tradeId}/confirm")
    @Operation(summary = "Confirm escrow and release funds")
    public ResponseEntity<EscrowResponse> confirm(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PathVariable Integer tradeId) {
        return ResponseEntity.ok(escrowService.confirmEscrow(tradeId, user.getId()));
    }

    @PostMapping("/{tradeId}/mark-paid")
    @Operation(summary = "Mark escrow as paid (Buyer only)")
    public ResponseEntity<EscrowResponse> markAsPaid(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PathVariable Integer tradeId) {
        return ResponseEntity.ok(escrowService.markAsPaid(tradeId, user.getId()));
    }

    @PostMapping("/{tradeId}/dispute")
    @Operation(summary = "Raise a dispute on an escrowed trade")
    public ResponseEntity<EscrowResponse> dispute(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PathVariable Integer tradeId,
                                                    @Valid @RequestBody DisputeRequest request) {
        return ResponseEntity.ok(escrowService.disputeEscrow(tradeId, user.getId(), request));
    }

    @GetMapping("/my")
    @Operation(summary = "Get user's escrows")
    public ResponseEntity<List<EscrowResponse>> getMyEscrows(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(escrowService.getUserEscrows(user.getId()));
    }

    @GetMapping("/admin/disputes")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Admin: Get all disputed escrows")
    public ResponseEntity<List<EscrowResponse>> getDisputes() {
        return ResponseEntity.ok(escrowService.getDisputes());
    }

    @PostMapping("/admin/{escrowId}/arbitrate")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Admin: Resolve a dispute")
    public ResponseEntity<EscrowResponse> arbitrate(@AuthenticationPrincipal AuthenticatedUser user,
                                                     @PathVariable Integer escrowId,
                                                     @Valid @RequestBody ArbitrateRequest request) {
        return ResponseEntity.ok(escrowService.arbitrate(escrowId, user.getId(), request));
    }
}
