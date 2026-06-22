package com.fintech.ai.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fintech.ai.entity.ConditionalOrder;
import com.fintech.ai.enums.OrderCondition;
import com.fintech.ai.enums.OrderStatus;
import com.fintech.ai.repository.ConditionalOrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ConditionalOrderScheduler {

    private final ConditionalOrderRepository orderRepository;
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("${app.service.trade-service-url}")
    private String tradeServiceUrl;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    @Scheduled(fixedRate = 30000) // Every 30 seconds
    public void checkConditionalOrders() {
        // Expire old orders
        List<ConditionalOrder> expired = orderRepository.findByStatusAndExpiresAtBefore(OrderStatus.ACTIVE, LocalDateTime.now());
        for (ConditionalOrder order : expired) {
            order.setStatus(OrderStatus.EXPIRED);
            orderRepository.save(order);
            log.info("CONDITIONAL_ORDER EXPIRED | orderId={} | userId={}", order.getId(), order.getUserId());
        }

        // Check active orders against live rates
        List<ConditionalOrder> activeOrders = orderRepository.findByStatus(OrderStatus.ACTIVE);
        if (activeOrders.isEmpty()) return;

        for (ConditionalOrder order : activeOrders) {
            try {
                BigDecimal currentRate = fetchRate(order.getSellCurrency(), order.getBuyCurrency());
                if (currentRate == null) continue;

                boolean triggered = false;
                if (order.getCondition() == OrderCondition.BELOW && currentRate.compareTo(order.getTargetRate()) <= 0) {
                    triggered = true;
                } else if (order.getCondition() == OrderCondition.ABOVE && currentRate.compareTo(order.getTargetRate()) >= 0) {
                    triggered = true;
                }

                if (triggered) {
                    log.info("CONDITIONAL_ORDER TRIGGERED | orderId={} | userId={} | currentRate={} | targetRate={}",
                            order.getId(), order.getUserId(), currentRate, order.getTargetRate());

                    order.setStatus(OrderStatus.TRIGGERED);
                    order.setTriggeredAt(LocalDateTime.now());
                    orderRepository.save(order);

                    // We log the trigger; the user will see it in their orders list and can manually execute
                    // In a production system, we'd use a service account token to execute the trade
                    log.info("CONDITIONAL_ORDER TRIGGERED OK | orderId={} | User should be notified to execute", order.getId());
                }
            } catch (Exception e) {
                log.warn("CONDITIONAL_ORDER CHECK FAILED | orderId={} | error={}", order.getId(), e.getMessage());
            }
        }
    }

    private BigDecimal fetchRate(String from, String to) {
        try {
            ResponseEntity<JsonNode> res = restTemplate.getForEntity(
                    tradeServiceUrl + "/api/trades/oracle/rates?base=" + from, JsonNode.class);
            JsonNode body = res.getBody();
            if (body != null && body.has("rates") && body.get("rates").has(to)) {
                return new BigDecimal(body.get("rates").get(to).asText());
            }
        } catch (Exception e) {
            log.warn("Rate fetch failed for {}/{}: {}", from, to, e.getMessage());
        }
        return null;
    }
}
