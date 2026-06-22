package com.fintech.wallet.api.controller;

import com.fintech.wallet.dto.CreateScheduledTransferRequest;
import com.fintech.wallet.dto.ScheduledTransferResponse;
import com.fintech.wallet.service.ScheduledTransferService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/wallets/{walletId}/scheduled-transfers")
@RequiredArgsConstructor
public class ScheduledTransferController {

    private final ScheduledTransferService scheduledTransferService;
    // Assuming we need to check if the wallet belongs to the authenticated user.
    // In WalletController, there's a logic to get the user ID and check ownership.
    private final com.fintech.wallet.service.WalletService walletService;

    private Integer getAuthenticatedUserId() {
        Object principal = SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (principal instanceof com.fintech.wallet.model.AuthenticatedUser) {
            return ((com.fintech.wallet.model.AuthenticatedUser) principal).getId();
        }
        throw new AccessDeniedException("User not authenticated properly");
    }

    private void verifyWalletOwnership(Integer walletId) {
        Integer userId = getAuthenticatedUserId();
        com.fintech.wallet.entity.Wallet wallet = walletService.getWallet(walletId);
        if (!wallet.getUserId().equals(userId)) {
            throw new AccessDeniedException("You do not own this wallet");
        }
    }

    @PostMapping
    public ResponseEntity<ScheduledTransferResponse> createScheduledTransfer(
            @PathVariable Integer walletId,
            @Valid @RequestBody CreateScheduledTransferRequest request) {
        verifyWalletOwnership(walletId);
        ScheduledTransferResponse response = scheduledTransferService.createScheduledTransfer(walletId, request);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @GetMapping
    public ResponseEntity<List<ScheduledTransferResponse>> getScheduledTransfers(
            @PathVariable Integer walletId) {
        verifyWalletOwnership(walletId);
        List<ScheduledTransferResponse> responses = scheduledTransferService.getScheduledTransfersByWallet(walletId);
        return ResponseEntity.ok(responses);
    }

    @PatchMapping("/{transferId}/cancel")
    public ResponseEntity<ScheduledTransferResponse> cancelScheduledTransfer(
            @PathVariable Integer walletId,
            @PathVariable UUID transferId) {
        verifyWalletOwnership(walletId);
        ScheduledTransferResponse response = scheduledTransferService.cancelScheduledTransfer(transferId, walletId);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{transferId}/pause")
    public ResponseEntity<ScheduledTransferResponse> pauseScheduledTransfer(
            @PathVariable Integer walletId,
            @PathVariable UUID transferId) {
        verifyWalletOwnership(walletId);
        ScheduledTransferResponse response = scheduledTransferService.pauseScheduledTransfer(transferId, walletId);
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{transferId}/resume")
    public ResponseEntity<ScheduledTransferResponse> resumeScheduledTransfer(
            @PathVariable Integer walletId,
            @PathVariable UUID transferId) {
        verifyWalletOwnership(walletId);
        ScheduledTransferResponse response = scheduledTransferService.resumeScheduledTransfer(transferId, walletId);
        return ResponseEntity.ok(response);
    }
}
