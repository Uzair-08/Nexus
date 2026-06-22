package com.fintech.wallet.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.annotation.DltHandler;
import org.springframework.retry.annotation.Backoff;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class FraudEventListener {

    private final StringRedisTemplate redisTemplate;
    private static final String FROZEN_ACCOUNTS_KEY = "frozen.accounts";

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "fraud.account.frozen", groupId = "wallet-service-fraud-group")
    public void handleAccountFrozen(ConsumerRecord<String, String> record) {
        String userId = record.value();
        log.warn("KAFKA_RECEIVE | fraud.account.frozen | userId={}", userId);
        redisTemplate.opsForSet().add(FROZEN_ACCOUNTS_KEY, userId);
    }

    @RetryableTopic(
        attempts = "3",
        backoff = @Backoff(delay = 1000, multiplier = 2.0),
        dltTopicSuffix = "-dlt"
    )
    @KafkaListener(topics = "fraud.account.unfrozen", groupId = "wallet-service-fraud-group")
    public void handleAccountUnfrozen(ConsumerRecord<String, String> record) {
        String userId = record.value();
        log.info("KAFKA_RECEIVE | fraud.account.unfrozen | userId={}", userId);
        redisTemplate.opsForSet().remove(FROZEN_ACCOUNTS_KEY, userId);
    }

    @DltHandler
    public void handleDlt(ConsumerRecord<String, String> record, Exception e, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("DLT ERROR | Topic: {} | Payload: {} | Exception: {}", topic, record.value(), e.getMessage());
    }
}
