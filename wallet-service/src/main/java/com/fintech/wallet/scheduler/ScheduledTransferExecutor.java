package com.fintech.wallet.scheduler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.wallet.entity.ScheduledTransfer;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import com.fintech.wallet.repository.ScheduledTransferRepository;
import com.fintech.wallet.repository.WalletRepository;
import com.fintech.wallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class ScheduledTransferExecutor {

    private final ScheduledTransferRepository repository;
    private final WalletService walletService;
    private final WalletRepository walletRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void executeDueTransfers() {
        List<ScheduledTransfer> due = repository.findDueTransfers(LocalDateTime.now());

        for (ScheduledTransfer transfer : due) {
            try {
                // 1. Call the EXISTING internal transfer logic in WalletService
                Wallet senderWallet = walletRepository.findById(transfer.getSenderWalletId())
                        .orElseThrow(() -> new RuntimeException("Sender wallet not found"));
                Wallet receiverWallet = walletRepository.findById(transfer.getReceiverWalletId())
                        .orElseThrow(() -> new RuntimeException("Receiver wallet not found"));

                walletService.transferDirect(senderWallet.getUserId(), transfer.getSenderWalletId(), 
                                             receiverWallet.getUserId(), transfer.getAmount());

                // 2. On success:
                transfer.setLastRunAt(LocalDateTime.now());
                transfer.setFailureCount(0);

                LocalDateTime next = calculateNextRunAt(transfer);
                if (next == null || (transfer.getEndDate() != null && next.isAfter(transfer.getEndDate()))) {
                    transfer.setStatus(ScheduledTransferStatus.COMPLETED);
                } else {
                    transfer.setNextRunAt(next);
                }

                // 3. Publish Kafka event
                publishEvent("SCHEDULED_TRANSFER_EXECUTED", transfer);

            } catch (Exception e) {
                // 4. On failure:
                transfer.setFailureCount(transfer.getFailureCount() + 1);
                if (transfer.getFailureCount() >= 3) {
                    transfer.setStatus(ScheduledTransferStatus.CANCELLED);
                    publishEvent("SCHEDULED_TRANSFER_FAILED", transfer);
                }
                log.error("Scheduled transfer {} failed: {}", transfer.getId(), e.getMessage());
            }

            repository.save(transfer);
        }
    }

    private LocalDateTime calculateNextRunAt(ScheduledTransfer transfer) {
        if (transfer.getScheduleType() == ScheduleType.ONCE) return null;
        if (transfer.getScheduleType() == ScheduleType.DAILY) return transfer.getLastRunAt().plusDays(1);
        if (transfer.getScheduleType() == ScheduleType.WEEKLY) return transfer.getLastRunAt().plusWeeks(1);
        if (transfer.getScheduleType() == ScheduleType.MONTHLY) return transfer.getLastRunAt().plusMonths(1);
        return null;
    }

    private void publishEvent(String eventType, ScheduledTransfer transfer) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("eventType", eventType);
            payload.put("transferId", transfer.getId().toString());
            payload.put("senderWalletId", transfer.getSenderWalletId());
            payload.put("receiverWalletId", transfer.getReceiverWalletId());
            payload.put("amount", transfer.getAmount());
            payload.put("currency", transfer.getCurrency());
            payload.put("timestamp", LocalDateTime.now().toString());
            
            // Adding userId so notification service can route WebSocket message
            Wallet senderWallet = walletRepository.findById(transfer.getSenderWalletId()).orElse(null);
            if (senderWallet != null) {
                payload.put("userId", senderWallet.getUserId());
            }

            // Sending to existing audit-events topic
            // Wait, the prompt said: "Payload: { transferId, senderWalletId, receiverWalletId, amount, currency, timestamp }"
            // But it also said "Publish Kafka event to "audit-events" topic with type SCHEDULED_TRANSFER_EXECUTED"
            // Let's wrap it in a structure that fits audit-events or just send the Map.
            kafkaTemplate.send("audit-events", objectMapper.writeValueAsString(payload));
        } catch (Exception e) {
            log.error("Failed to publish audit event for scheduled transfer", e);
        }
    }
}
