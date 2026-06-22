package com.fintech.ledger.kafka;

import com.fintech.ledger.event.AuditEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.retry.annotation.Backoff;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
@RequiredArgsConstructor
public class AuditEventConsumer {

    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    // For a real production app, we would save this to Elasticsearch or a dedicated Postgres table.
    // Since this is a POC, logging it cleanly as a centralized stream is enough.
    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "audit-events", groupId = "ledger-audit-group")
    @Transactional
    public void consumeAuditEvent(String payload) {
        try {
            AuditEvent event = objectMapper.readValue(payload, AuditEvent.class);
            log.info("️ [CENTRAL AUDIT LOG] | Event: {} | Source: {} | User: {} | Details: {} | Time: {}",
                    event.getEventType(), event.getSourceService(), event.getUsername(), event.getDetails(), event.getTimestamp());
        } catch (Exception e) {
            log.error("Failed to parse or process Audit Event: {}", payload, e);
            throw new RuntimeException(e); // Rethrow to trigger DLT
        }
    }

    @DltHandler
    public void handleDlt(String payload, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, payload, e.getMessage());
    }
}
