package com.fintech.notification.service;

import com.fintech.notification.model.AuditEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.retry.annotation.Backoff;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationKafkaListener {

    private final SimpMessagingTemplate messagingTemplate;
    private final com.fintech.notification.repository.NotificationRepository notificationRepository;

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "audit-events", groupId = "notification-group")
    public void handleAuditEvent(AuditEvent event) {
        log.info("Received AuditEvent for Notification: {}", event);

        Integer userId = null;
        try {
            if (event.getUsername() != null && event.getUsername().startsWith("User ")) {
                userId = Integer.parseInt(event.getUsername().replace("User ", ""));
            }
        } catch (Exception e) {
            log.warn("Could not parse userId from username: {}", event.getUsername());
        }

        com.fintech.notification.model.Notification notification = com.fintech.notification.model.Notification.builder()
                .type(event.getEventType())
                .title(event.getEventType().replace("_", " "))
                .message(event.getDetails())
                .userId(userId)
                .read(false)
                .createdAt(event.getTimestamp() != null ? event.getTimestamp() : java.time.LocalDateTime.now())
                .build();

        notificationRepository.save(notification);

        if (userId != null) {
            messagingTemplate.convertAndSend("/topic/notifications/" + userId, notification);
        } else {
            messagingTemplate.convertAndSend("/topic/notifications/global", notification);
        }
        
        log.debug("Pushed notification to WebSocket clients and saved to DB.");
    }

    @DltHandler
    public void handleDlt(AuditEvent payload, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, payload, e.getMessage());
    }
}
