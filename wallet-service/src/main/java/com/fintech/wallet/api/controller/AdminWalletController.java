package com.fintech.wallet.api.controller;

import com.fintech.wallet.dto.EntityMapper;
import com.fintech.wallet.dto.WalletResponse;
import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.service.WalletService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/wallets/admin")
@RequiredArgsConstructor
@Tag(name = "Admin Wallet", description = "Admin specific wallet operations")
public class AdminWalletController {

    private final WalletService walletService;
    private final EntityMapper entityMapper;
    private final MessageSource messageSource;

    @PostMapping("/{walletId}/toggle-freeze")
    @Operation(summary = "Freeze or unfreeze a wallet")
    public ResponseEntity<Map<String, String>> toggleFreeze(@PathVariable Integer walletId) {
        var wallet = walletService.toggleFreeze(walletId);
        String stateStr = Boolean.TRUE.equals(wallet.getActive()) ? "UNFROZEN" : "FROZEN";
        return ResponseEntity.ok(Map.of(
                "message", messageSource.getMessage("success.wallet.toggle.freeze",
                        new Object[]{walletId, stateStr}, Locale.getDefault()),
                "status", "SUCCESS",
                "active", String.valueOf(wallet.getActive())
        ));
    }

    @GetMapping("/metrics/liquidity")
    @Operation(summary = "Get total system liquidity by currency")
    public ResponseEntity<Map<Currency, BigDecimal>> getLiquidityMetrics() {
        return ResponseEntity.ok(walletService.getLiquidityMetrics());
    }

    @GetMapping("/metrics/revenue")
    @Operation(summary = "Get total platform commission revenue by currency")
    public ResponseEntity<Map<Currency, BigDecimal>> getRevenueMetrics() {
        return ResponseEntity.ok(walletService.getRevenueMetrics());
    }

    @GetMapping("/all")
    @Operation(summary = "Get all platform wallets")
    public ResponseEntity<List<WalletResponse>> getAllWallets() {
        return ResponseEntity.ok(walletService.getAllWallets().stream()
                .map(entityMapper::toWalletResponse)
                .toList());
    }
}
