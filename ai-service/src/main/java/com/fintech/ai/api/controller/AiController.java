package com.fintech.ai.api.controller;

import com.fintech.ai.dto.*;
import com.fintech.ai.entity.ConditionalOrder;
import com.fintech.ai.enums.OrderStatus;
import com.fintech.ai.exception.ResourceNotFoundException;
import com.fintech.ai.model.AuthenticatedUser;
import com.fintech.ai.repository.ConditionalOrderRepository;
import com.fintech.ai.service.AiService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
@Slf4j
public class AiController {

    private final AiService aiService;
    private final ConditionalOrderRepository orderRepository;

    @PostMapping("/chat")
    @Operation(summary = "Parse a natural language command using AI")
    public ResponseEntity<IntentResponse> chat(@AuthenticationPrincipal AuthenticatedUser user,
                                                @Valid @RequestBody CommandRequest request,
                                                HttpServletRequest httpRequest) {
        String token = extractToken(httpRequest);
        IntentResponse response = aiService.parseCommand(request.getMessage(), request.getHistory(), user.getId(), token);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/execute")
    @Operation(summary = "Execute confirmed intents")
    public ResponseEntity<ExecutionResult> execute(@AuthenticationPrincipal AuthenticatedUser user,
                                                    @Valid @RequestBody ExecuteRequest request,
                                                    HttpServletRequest httpRequest) {
        String token = extractToken(httpRequest);
        ExecutionResult result = aiService.executeIntents(request.getIntents(), user.getId(), token);
        return ResponseEntity.ok(result);
    }

    @GetMapping("/orders")
    @Operation(summary = "List user's conditional orders")
    public ResponseEntity<List<ConditionalOrder>> getOrders(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok(orderRepository.findByUserIdOrderByCreatedAtDesc(user.getId()));
    }

    @DeleteMapping("/orders/{id}")
    @Operation(summary = "Cancel a conditional order")
    public ResponseEntity<Void> cancelOrder(@AuthenticationPrincipal AuthenticatedUser user,
                                             @PathVariable Integer id) {
        ConditionalOrder order = orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Conditional order not found"));
        if (!order.getUserId().equals(user.getId())) {
            throw new IllegalArgumentException("You do not own this order");
        }
        if (order.getStatus() != OrderStatus.ACTIVE) {
            throw new IllegalArgumentException("Only active orders can be cancelled");
        }
        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(order);
        return ResponseEntity.noContent().build();
    }

    private String extractToken(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            return header.substring(7);
        }
        return "";
    }
}
