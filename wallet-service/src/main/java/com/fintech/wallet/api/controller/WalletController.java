package com.fintech.wallet.api.controller;

import com.fintech.wallet.dto.*;
import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.model.AuthenticatedUser;
import com.fintech.wallet.service.WalletService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/wallets")
@RequiredArgsConstructor
@Tag(name = "Wallets", description = "Wallet management and deposits")
public class WalletController {

    private final WalletService walletService;
    private final EntityMapper mapper;

    @PostMapping
    @Operation(summary = "Create a wallet")
    public ResponseEntity<WalletResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                                  @Valid @RequestBody CreateWalletRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(mapper.toWalletResponse(walletService.createWallet(user.getId(), req)));
    }

    @GetMapping
    @Operation(summary = "List my wallets")
    public ResponseEntity<List<WalletResponse>> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<WalletResponse> response = walletService.getUserWallets(user.getId()).stream()
                .map(mapper::toWalletResponse)
                .toList();
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get wallet details")
    public ResponseEntity<WalletResponse> get(@AuthenticationPrincipal AuthenticatedUser user,
                                               @PathVariable Integer id) {
        return ResponseEntity.ok(mapper.toWalletResponse(walletService.getWallet(id)));
    }

    @PostMapping("/{id}/deposit")
    @Operation(summary = "Deposit funds externally")
    public ResponseEntity<WalletResponse> deposit(@AuthenticationPrincipal AuthenticatedUser user,
                                                   @PathVariable Integer id,
                                                   @Valid @RequestBody DepositRequest req) {
        return ResponseEntity.ok(mapper.toWalletResponse(walletService.deposit(user.getId(), id, req)));
    }

    @PostMapping("/{id}/withdraw")
    @Operation(summary = "Withdraw funds back to SYSTEM wallet")
    public ResponseEntity<WalletResponse> withdraw(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PathVariable Integer id,
                                                    @Valid @RequestBody WithdrawRequest req) {
        return ResponseEntity.ok(mapper.toWalletResponse(walletService.withdraw(user.getId(), id, req.getAmount())));
    }

    @PostMapping("/{id}/transfer-direct")
    @Operation(summary = "Direct P2P transfer to another user")
    public ResponseEntity<WalletResponse> transferDirect(@AuthenticationPrincipal AuthenticatedUser user,
                                                         @PathVariable Integer id,
                                                         @Valid @RequestBody DirectTransferRequest req) {
        return ResponseEntity.ok(mapper.toWalletResponse(walletService.transferDirect(user.getId(), id, req.getDestinationUserId(), req.getAmount())));
    }

    @GetMapping("/internal/by-user-and-currency")
    @Operation(summary = "Find wallet by user and currency (internal)")
    public ResponseEntity<WalletResponse> findByUserAndCurrency(@RequestParam Integer userId,
                                                                  @RequestParam String currency) {
        var curr = Currency.valueOf(currency);
        var wallet = walletService.getOrCreateWallet(userId, curr);
        return ResponseEntity.ok(mapper.toWalletResponse(wallet));
    }

    @GetMapping("/internal/user/{userId}")
    @Operation(summary = "Get all wallets for a user (internal)")
    public ResponseEntity<List<WalletResponse>> getInternalUserWallets(@PathVariable Integer userId) {
        List<WalletResponse> response = walletService.getUserWallets(userId).stream()
                .map(mapper::toWalletResponse)
                .toList();
        return ResponseEntity.ok(response);
    }
}
