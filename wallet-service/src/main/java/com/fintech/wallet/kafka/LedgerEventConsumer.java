package com.fintech.wallet.kafka;

import com.fintech.wallet.event.LedgerEntryCreatedEvent;
import com.fintech.wallet.event.AuditEvent;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.retry.annotation.Backoff;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class LedgerEventConsumer {

    private final WalletRepository walletRepository;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final org.springframework.data.redis.core.StringRedisTemplate redisTemplate;

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "ledger-events", groupId = "wallet-group")
    @Transactional
    public void consumeLedgerEvent(String payload) {
        try {
            LedgerEntryCreatedEvent event = objectMapper.readValue(payload, LedgerEntryCreatedEvent.class);
            log.info("Received LedgerEntryCreatedEvent: {}", event);

            Wallet wallet = walletRepository.findByIdWithLock(event.getWalletId())
                .orElse(null);

            if (wallet == null) {
                log.warn("Wallet {} not found for ledger event {}", event.getWalletId(), event.getReferenceId());
                return;
            }

            String eventType;
            if ("CREDIT".equals(event.getEntryType())) {
                wallet.setAvailableBalance(wallet.getAvailableBalance().add(event.getAmount()));
                eventType = "FUNDS_CREDITED";
            } else if ("DEBIT".equals(event.getEntryType())) {
                if (Boolean.TRUE.equals(redisTemplate.hasKey("processed_tx:" + event.getWalletId() + ":" + event.getReferenceId()))) {
                    log.info("Balance already deducted synchronously for wallet {} ref {}", wallet.getId(), event.getReferenceId());
                } else {
                    wallet.setAvailableBalance(wallet.getAvailableBalance().subtract(event.getAmount()));
                }
                eventType = "FUNDS_DEBITED";
            } else {
                return;
            }

            walletRepository.save(wallet);
            log.info("Wallet {} balance asynchronously updated to {} due to Ledger event", wallet.getId(), wallet.getAvailableBalance());
            
            // Publish balance update back to ledger-service so it can record the accurate balanceAfter
            com.fintech.wallet.event.LedgerBalanceUpdatedEvent balanceEvent = com.fintech.wallet.event.LedgerBalanceUpdatedEvent.builder()
                .referenceId(event.getReferenceId())
                .walletId(event.getWalletId())
                .balanceAfter(wallet.getAvailableBalance())
                .build();
            kafkaTemplate.send("ledger-balance-updates", balanceEvent);

            // Send audit event for notification
            kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType(eventType)
                .sourceService("wallet-service")
                .username("User " + wallet.getUserId())
                .details(eventType.equals("FUNDS_CREDITED") ? "Received " + event.getAmount() + " " + wallet.getCurrency() : "Sent/Withdrew " + event.getAmount() + " " + wallet.getCurrency())
                .timestamp(java.time.LocalDateTime.now())
                .build());

            // Send to fraud-service
            com.fintech.wallet.event.WalletEvent fraudEvent = com.fintech.wallet.event.WalletEvent.builder()
                .userId(wallet.getUserId())
                .eventType("FUNDS_CREDITED".equals(eventType) ? "DEPOSIT" : "WITHDRAWAL")
                .amount(event.getAmount())
                .currency(wallet.getCurrency().name())
                .build();
            kafkaTemplate.send("wallet-events", objectMapper.writeValueAsString(fraudEvent));
                
        } catch (Exception e) {
            log.error("Failed to parse or process Ledger Event: {}", payload, e);
            throw new RuntimeException(e);
        }
    }

    @DltHandler
    public void handleDlt(String payload, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, payload, e.getMessage());
    }
}
