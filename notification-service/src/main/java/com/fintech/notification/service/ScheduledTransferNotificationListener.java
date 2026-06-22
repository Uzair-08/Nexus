package com.fintech.notification.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class ScheduledTransferNotificationListener {

    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;
    private final com.fintech.notification.repository.NotificationRepository notificationRepository;

    @KafkaListener(topics = "audit-events", groupId = "scheduled-transfer-notification-group")
    public void handleScheduledTransferEvents(String payload) {
        try {
            JsonNode node = objectMapper.readTree(payload);
            if (!node.has("eventType")) return;

            String type = node.get("eventType").asText();
            if ("SCHEDULED_TRANSFER_EXECUTED".equals(type) || "SCHEDULED_TRANSFER_FAILED".equals(type)) {
                log.info("Processing scheduled transfer event: {}", type);
                
                String amount = node.has("amount") ? node.get("amount").asText() : "";
                String currency = node.has("currency") ? node.get("currency").asText() : "";
                // To route to correct user, we need userId. The payload has senderWalletId. 
                // Wait, notification service doesn't have wallet repository! 
                // Let's assume the payload sent by wallet-service should also include userId to make it easier, 
                // OR we fetch the wallet here? Notification service doesn't have wallets.
                // Let's modify ScheduledTransferExecutor to include 'userId' in the payload!
                
                Integer userId = node.has("userId") ? node.get("userId").asInt() : null;
                
                String message;
                if ("SCHEDULED_TRANSFER_EXECUTED".equals(type)) {
                    message = String.format("Scheduled transfer of %s %s was sent successfully", amount, currency);
                } else {
                    message = String.format("Scheduled transfer of %s %s failed and has been cancelled after 3 attempts", amount, currency);
                }

                com.fintech.notification.model.Notification notification = com.fintech.notification.model.Notification.builder()
                        .type(type)
                        .title(type.replace("_", " "))
                        .message(message)
                        .userId(userId)
                        .read(false)
                        .createdAt(LocalDateTime.now())
                        .build();

                notificationRepository.save(notification);

                if (userId != null) {
                    messagingTemplate.convertAndSend("/topic/notifications/" + userId, notification);
                }
            }
        } catch (Exception e) {
            log.error("Failed to process scheduled transfer event", e);
        }
    }
}
