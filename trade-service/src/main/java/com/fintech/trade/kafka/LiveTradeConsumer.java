package com.fintech.trade.kafka;

import com.fintech.trade.event.TradeExecutedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class LiveTradeConsumer {

    private final SimpMessagingTemplate messagingTemplate;

    @KafkaListener(topics = "live-trades", groupId = "trade-websocket-group")
    public void consumeLiveTrade(TradeExecutedEvent event) {
        log.info("Received TradeExecutedEvent for WebSocket broadcast: {}", event.getTradeId());
        // Broadcast the event to all WebSocket subscribers on /topic/trades
        messagingTemplate.convertAndSend("/topic/trades", event);
    }
}
