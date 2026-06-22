package com.fintech.trade.api.controller;

import com.fintech.trade.dto.*;
import com.fintech.trade.entity.TradeFill;
import com.fintech.trade.model.AuthenticatedUser;
import com.fintech.trade.service.TradeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/trades")
@RequiredArgsConstructor
@Tag(name = "Trades", description = "Manage DIRECT and ESCROW trade offers")
public class TradeController {

    private final TradeService tradeService;
    private final EntityMapper mapper;

    @PostMapping
    @Operation(summary = "Create a new trade offer (DIRECT or ESCROW)")
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Trade created"),
        @ApiResponse(responseCode = "400", description = "Invalid request or insufficient funds"),
        @ApiResponse(responseCode = "403", description = "Admins cannot create trades")
    })
    public ResponseEntity<TradeResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                                @Valid @RequestBody CreateTradeRequest req) {
        if ("ADMIN".equalsIgnoreCase(user.getRole()) || "ROLE_ADMIN".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("Access Denied: Administrators cannot create P2P trades.");
        }
        TradeResponse response = mapper.toTradeResponse(tradeService.createTrade(user.getId(), req));
        response.setFills(List.of());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/oracle/rates")
    @Operation(summary = "Get live market rates from oracle API")
    @ApiResponse(responseCode = "200", description = "Current market rates")
    public ResponseEntity<MarketOracleResponse> getOracleRates(
            @Parameter(description = "Base currency, e.g. USD") @RequestParam String base) {
        return ResponseEntity.ok(tradeService.getOracleRates(base));
    }

    @GetMapping("/internal/oracle/rates")
    @Operation(summary = "Get live market rates from oracle API (internal)")
    public ResponseEntity<MarketOracleResponse> getInternalOracleRates(@RequestParam String base) {
        return ResponseEntity.ok(tradeService.getOracleRates(base));
    }

    @GetMapping("/convert/preview")
    @Operation(summary = "Preview a currency conversion at current market rate")
    @ApiResponse(responseCode = "200", description = "Conversion preview")
    public ResponseEntity<ConversionPreviewResponse> previewConversion(
            @RequestParam String fromCurrency,
            @RequestParam String toCurrency,
            @RequestParam java.math.BigDecimal amount) {
        return ResponseEntity.ok(tradeService.previewConversion(fromCurrency, toCurrency, amount));
    }

    @GetMapping
    @Operation(summary = "Browse open trades. Filter by currency and tradeType (DIRECT or ESCROW).")
    @ApiResponse(responseCode = "200", description = "Paginated list of trades")
    public ResponseEntity<Page<TradeResponse>> all(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Parameter(description = "Filter by sell currency") @RequestParam(required = false) String sellCurrency,
            @Parameter(description = "Filter by buy currency") @RequestParam(required = false) String buyCurrency,
            @Parameter(description = "DIRECT or ESCROW") @RequestParam(required = false) String tradeType,
            @PageableDefault(size = 20, sort = "createdAt", direction = org.springframework.data.domain.Sort.Direction.DESC) Pageable p) {
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getRole()) || "ROLE_ADMIN".equalsIgnoreCase(user.getRole());
        if (isAdmin) {
            return ResponseEntity.ok(tradeService.getAllTrades(p));
        } else {
            return ResponseEntity.ok(tradeService.getOpenTrades(sellCurrency, buyCurrency, tradeType, p));
        }
    }

    @GetMapping("/my")
    @Operation(summary = "Get all trades created by or filled by the authenticated user")
    @ApiResponse(responseCode = "200", description = "User's trades")
    public ResponseEntity<Page<TradeResponse>> mine(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @PageableDefault(size = 20) Pageable p) {
        return ResponseEntity.ok(tradeService.getUserTrades(user.getId(), p));
    }

    @GetMapping("/me/summary")
    @Operation(summary = "Get user's trade summary (active, escrowed, 30-day volume)")
    public ResponseEntity<TradeSummaryResponse> summary(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(tradeService.getTradeSummary(user.getId()));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get full trade details including fill history")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Trade found"),
        @ApiResponse(responseCode = "404", description = "Trade not found")
    })
    public ResponseEntity<TradeResponse> get(@PathVariable Integer id) {
        return ResponseEntity.ok(tradeService.findTradeWithFills(id));
    }

    @GetMapping("/{id}/fills")
    @Operation(summary = "Get fill history for a specific trade")
    @ApiResponse(responseCode = "200", description = "Fill history")
    public ResponseEntity<List<TradeFillResponse>> getFills(@PathVariable Integer id) {
        return ResponseEntity.ok(tradeService.getFills(id));
    }

    @PostMapping("/{id}/accept")
    @Operation(summary = "Accept the full remaining amount of a DIRECT trade")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Trade accepted and settled"),
        @ApiResponse(responseCode = "400", description = "Invalid state or insufficient funds")
    })
    public ResponseEntity<TradeResponse> accept(@AuthenticationPrincipal AuthenticatedUser user,
                                                @PathVariable Integer id) {
        if ("ADMIN".equalsIgnoreCase(user.getRole()) || "ROLE_ADMIN".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("Access Denied: Administrators cannot accept trades.");
        }
        return ResponseEntity.ok(mapper.toTradeResponse(tradeService.acceptTrade(user.getId(), id)));
    }

    @PostMapping("/{id}/partial-accept")
    @Operation(summary = "Partially fill a DIRECT trade with a specified amount (must be multiple of 5%)")
    @ApiResponses({
        @ApiResponse(responseCode = "201", description = "Partial fill recorded and funds transferred"),
        @ApiResponse(responseCode = "400", description = "Invalid fill amount or insufficient funds")
    })
    public ResponseEntity<TradeFillResponse> partialAccept(@AuthenticationPrincipal AuthenticatedUser user,
                                                           @PathVariable Integer id,
                                                           @Valid @RequestBody PartialAcceptRequest req) {
        if ("ADMIN".equalsIgnoreCase(user.getRole()) || "ROLE_ADMIN".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("Access Denied: Administrators cannot fill trades.");
        }
        TradeFill fill = tradeService.partialAcceptTrade(user.getId(), id, req);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toTradeFillResponse(fill));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update an open trade's sell amount or exchange rate")
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Trade updated"),
        @ApiResponse(responseCode = "400", description = "Trade is not in OPEN state")
    })
    public ResponseEntity<TradeResponse> update(@AuthenticationPrincipal AuthenticatedUser user,
                                                @PathVariable Integer id,
                                                @Valid @RequestBody UpdateTradeRequest req) {
        TradeResponse response = mapper.toTradeResponse(tradeService.updateTrade(user.getId(), id, req));
        response.setFills(tradeService.getFills(id));
        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Cancel and delete an open trade")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Trade deleted"),
        @ApiResponse(responseCode = "400", description = "Only the seller can delete their trade")
    })
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser user,
                                       @PathVariable Integer id) {
        tradeService.deleteTrade(user.getId(), id);
        return ResponseEntity.noContent().build();
    }
}
