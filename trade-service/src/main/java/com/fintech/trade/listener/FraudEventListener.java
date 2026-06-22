package com.fintech.trade.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class FraudEventListener {

    private final StringRedisTemplate redisTemplate;
    private static final String FROZEN_ACCOUNTS_KEY = "frozen.accounts";

    @KafkaListener(topics = "fraud.account.frozen", groupId = "trade-service-fraud-group")
    public void handleAccountFrozen(ConsumerRecord<String, String> record) {
        String userId = record.value();
        log.warn("KAFKA_RECEIVE | fraud.account.frozen | userId={}", userId);
        redisTemplate.opsForSet().add(FROZEN_ACCOUNTS_KEY, userId);
    }

    @KafkaListener(topics = "fraud.account.unfrozen", groupId = "trade-service-fraud-group")
    public void handleAccountUnfrozen(ConsumerRecord<String, String> record) {
        String userId = record.value();
        log.info("KAFKA_RECEIVE | fraud.account.unfrozen | userId={}", userId);
        redisTemplate.opsForSet().remove(FROZEN_ACCOUNTS_KEY, userId);
    }
}
