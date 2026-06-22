package com.fintech.ledger.kafka;

import com.fintech.ledger.dto.TransferRequest;
import com.fintech.ledger.service.LedgerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.retry.annotation.Backoff;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class TransferCommandConsumer {

    private final LedgerService ledgerService;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "transfer-commands", groupId = "ledger-transfer-group")
    public void consumeTransferCommand(String payload) {
        try {
            Map<String, Object> command = objectMapper.readValue(payload, new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>(){});
            log.info("Received ExecuteTransferCommand: {}", command);
        
        TransferRequest request = new TransferRequest();
        request.setFromWalletId((Integer) command.get("fromWalletId"));
        request.setToWalletId((Integer) command.get("toWalletId"));
        request.setAmount(new BigDecimal(command.get("amount").toString()));
        request.setTradeId((Integer) command.get("tradeId"));
        request.setDescription((String) command.get("description"));

        ledgerService.transfer(request);
        } catch (Exception e) {
            log.error("Failed to parse or process Transfer Command: {}", payload, e);
            throw new RuntimeException(e); // Rethrow to trigger DLT
        }
    }

    @DltHandler
    public void handleDlt(String payload, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, payload, e.getMessage());
    }
}
