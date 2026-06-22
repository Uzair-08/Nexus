package com.fintech.fraud.listener;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.fraud.dto.TradeSettledEvent;
import com.fintech.fraud.dto.WalletEvent;
import com.fintech.fraud.service.FraudDetectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class FraudKafkaListener {

    private final FraudDetectionService fraudDetectionService;
    private final ObjectMapper objectMapper;

    @org.springframework.kafka.annotation.RetryableTopic(
            attempts = "3",
            backoff = @org.springframework.retry.annotation.Backoff(delay = 1000, multiplier = 2.0),
            autoCreateTopics = "true",
            dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "wallet-events", groupId = "fraud-service-group")
    public void listenWalletEvents(String message) {
        try {
            WalletEvent event = objectMapper.readValue(message, WalletEvent.class);
            fraudDetectionService.analyzeTransaction(event);
        } catch (Exception e) {
            log.error("Error processing wallet-events message: {}", e.getMessage());
            throw new RuntimeException(e);
        }
    }

    @org.springframework.kafka.annotation.RetryableTopic(
            attempts = "3",
            backoff = @org.springframework.retry.annotation.Backoff(delay = 1000, multiplier = 2.0),
            autoCreateTopics = "true",
            dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "trade.settled", groupId = "fraud-service-group")
    public void listenTradeSettledEvents(String message) {
        try {
            TradeSettledEvent event = objectMapper.readValue(message, TradeSettledEvent.class);
            fraudDetectionService.handleTradeSettled(event);
        } catch (Exception e) {
            log.error("Error processing trade.settled message: {}", e.getMessage());
            throw new RuntimeException(e);
        }
    }
    
    @org.springframework.kafka.annotation.DltHandler
    public void processDlt(String message, @org.springframework.messaging.handler.annotation.Header(org.springframework.kafka.support.KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT Received on topic {} : {}", topic, message);
    }
}
