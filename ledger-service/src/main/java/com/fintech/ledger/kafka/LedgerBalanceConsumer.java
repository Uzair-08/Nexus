package com.fintech.ledger.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.ledger.entity.LedgerEntry;
import com.fintech.ledger.event.LedgerBalanceUpdatedEvent;
import com.fintech.ledger.repository.LedgerEntryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class LedgerBalanceConsumer {

    private final LedgerEntryRepository ledgerEntryRepository;
    private final ObjectMapper objectMapper;

    @KafkaListener(topics = "ledger-balance-updates", groupId = "ledger-balance-group")
    @Transactional
    public void consumeBalanceUpdate(String payload) {
        try {
            LedgerBalanceUpdatedEvent event = objectMapper.readValue(payload, LedgerBalanceUpdatedEvent.class);
            log.info("Received LedgerBalanceUpdatedEvent for wallet {} reference {}", event.getWalletId(), event.getReferenceId());

            List<LedgerEntry> entries = ledgerEntryRepository.findByReferenceIdAndWalletId(event.getReferenceId(), event.getWalletId());
            if (entries.isEmpty()) {
                log.warn("No ledger entries found for reference {} and wallet {}", event.getReferenceId(), event.getWalletId());
                return;
            }

            for (LedgerEntry entry : entries) {
                entry.setBalanceAfter(event.getBalanceAfter());
            }
            ledgerEntryRepository.saveAll(entries);
            log.info("Updated balanceAfter to {} for {} ledger entries", event.getBalanceAfter(), entries.size());

        } catch (Exception e) {
            log.error("Failed to parse or process LedgerBalanceUpdatedEvent: {}", payload, e);
        }
    }
}
