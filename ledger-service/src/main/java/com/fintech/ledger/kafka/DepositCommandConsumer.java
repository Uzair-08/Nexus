package com.fintech.ledger.kafka;

import com.fintech.ledger.entity.LedgerEntry;
import com.fintech.ledger.enums.EntryType;
import com.fintech.ledger.event.ExecuteDepositCommand;
import com.fintech.ledger.event.LedgerEntryCreatedEvent;
import com.fintech.ledger.repository.LedgerEntryRepository;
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
public class DepositCommandConsumer {

    private final LedgerEntryRepository ledgerEntryRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "deposit-commands", groupId = "ledger-deposit-group")
    @Transactional
    public void consumeDepositCommand(String payload) {
        try {
            ExecuteDepositCommand command = objectMapper.readValue(payload, ExecuteDepositCommand.class);
            log.info("Received ExecuteDepositCommand: {}", command);

        // Compute running balance BEFORE this deposit, then add the deposited amount
        java.math.BigDecimal balanceBefore = ledgerEntryRepository.computeRunningBalance(command.getWalletId());
        java.math.BigDecimal balanceAfter = balanceBefore.add(command.getAmount());

        // Single entry CREDIT for external deposits
        LedgerEntry creditEntry = ledgerEntryRepository.save(LedgerEntry.builder()
                .walletId(command.getWalletId())
                .entryType(EntryType.CREDIT)
                .amount(command.getAmount())
                .balanceAfter(balanceAfter)
                .referenceId(command.getReferenceId())
                .description("External Deposit via " + command.getPaymentMethod())
                .build());

        // Publish event for wallet service to update balance
        kafkaTemplate.send("ledger-events", LedgerEntryCreatedEvent.builder()
                .referenceId(command.getReferenceId())
                .walletId(command.getWalletId())
                .entryType("CREDIT")
                .amount(command.getAmount())
                .createdAt(creditEntry.getCreatedAt())
                .build());

        log.info("Processed Deposit Command and published ledger-event. refId={}", command.getReferenceId());
        } catch (Exception e) {
            log.error("Failed to parse or process Deposit Command: {}", payload, e);
            throw new RuntimeException(e); // Rethrow to trigger DLT
        }
    }

    @DltHandler
    public void handleDlt(String payload, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, payload, e.getMessage());
    }
}
