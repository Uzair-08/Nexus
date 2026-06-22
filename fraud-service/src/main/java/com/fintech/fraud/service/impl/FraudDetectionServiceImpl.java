package com.fintech.fraud.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.fraud.dto.*;
import com.fintech.fraud.entity.FraudAlert;
import com.fintech.fraud.entity.TransactionHistory;
import com.fintech.fraud.entity.UserRiskProfile;
import com.fintech.fraud.enums.AlertStatus;
import com.fintech.fraud.enums.RiskLevel;
import com.fintech.fraud.exception.ResourceNotFoundException;
import com.fintech.fraud.repository.FraudAlertRepository;
import com.fintech.fraud.repository.TransactionHistoryRepository;
import com.fintech.fraud.repository.UserRiskProfileRepository;
import com.fintech.fraud.service.FraudDetectionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class FraudDetectionServiceImpl implements FraudDetectionService {

    private final UserRiskProfileRepository profileRepository;
    private final FraudAlertRepository alertRepository;
    private final TransactionHistoryRepository historyRepository;
    private final StringRedisTemplate redisTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectMapper objectMapper;

    @Override
    @Async
    @Transactional
    public void analyzeTransaction(WalletEvent event) {
        log.info("FRAUD_CHECK | WALLET_EVENT | userId={} | type={} | amount={} {}", 
                event.getUserId(), event.getEventType(), event.getAmount(), event.getCurrency());
        
        UserRiskProfile profile = getOrCreateProfile(event.getUserId());
        if (profile.getIsFrozen()) {
            return;
        }

        BigDecimal usdAmount = convertToUsd(event.getAmount(), event.getCurrency());

        historyRepository.save(TransactionHistory.builder()
                .userId(event.getUserId())
                .eventType(event.getEventType())
                .amountUsd(usdAmount)
                .build());

        profile.setLifetimeVolume(profile.getLifetimeVolume().add(usdAmount));

        // Algorithm 1: Deposit/Withdrawal Velocity
        checkVelocity(profile, event.getUserId(), event.getEventType(), usdAmount);

        // Algorithm 2: Statistical Anomaly (Z-Score)
        checkStatisticalAnomaly(profile, event.getUserId(), usdAmount);

        // Algorithm 3: Multi-Currency Structuring
        checkStructuring(profile, event.getUserId());

        // Algorithm 4: IQR Outlier Detection
        checkIqrOutlier(profile, event.getUserId(), usdAmount);

        // Old Algorithm: Escalating Transaction Sizes
        checkEscalatingSizes(profile, event.getUserId(), usdAmount);

        updateRiskLevel(profile);
        
        profileRepository.save(profile);
    }

    @Override
    @Transactional
    public void handleTradeSettled(TradeSettledEvent event) {
        log.info("FRAUD_CHECK | TRADE_SETTLED | tradeId={}", event.getTradeId());
        
        UserRiskProfile sellerProfile = getOrCreateProfile(event.getSellerId());
        
        if (!sellerProfile.getIsFrozen()) {
            checkRateManipulation(sellerProfile, event);
            profileRepository.save(sellerProfile);
        }

        UserRiskProfile buyerProfile = getOrCreateProfile(event.getBuyerId());
        if (!buyerProfile.getIsFrozen()) {
            updateRiskLevel(buyerProfile);
            profileRepository.save(buyerProfile);
        }
    }

    private void checkVelocity(UserRiskProfile profile, Integer userId, String type, BigDecimal usdAmount) {
        if (!type.equals("DEPOSIT") && !type.equals("WITHDRAWAL")) return;

        String key = "velocity:" + userId;
        long now = System.currentTimeMillis();
        long oneHourAgo = now - 3600000;

        redisTemplate.opsForZSet().add(key, now + "-" + UUID.randomUUID(), now);
        redisTemplate.opsForZSet().removeRangeByScore(key, 0, oneHourAgo - 1);
        Long txCount = redisTemplate.opsForZSet().count(key, oneHourAgo, now);
        redisTemplate.expire(key, 2, TimeUnit.HOURS);

        if (txCount != null && txCount > 10) {
            triggerAlert(profile, "VELOCITY_BREACH", "HIGH", 
                    "More than 10 transactions in 60 minutes. Count: " + txCount, 75.0);
        }
    }

    private void checkStatisticalAnomaly(UserRiskProfile profile, Integer userId, BigDecimal currentUsd) {
        List<BigDecimal> amounts = historyRepository.findRecentAmountUsdByUserId(userId, PageRequest.of(0, 30));
        if (amounts.size() < 5) return;

        double sum = 0;
        for (BigDecimal amt : amounts) {
            sum += amt.doubleValue();
        }
        double mean = sum / amounts.size();

        double varianceSum = 0;
        for (BigDecimal amt : amounts) {
            varianceSum += Math.pow(amt.doubleValue() - mean, 2);
        }
        double stdDev = Math.sqrt(varianceSum / amounts.size());

        if (stdDev == 0) return;

        double zScore = Math.abs((currentUsd.doubleValue() - mean) / stdDev);

        if (zScore > 3.0) {
            triggerAlert(profile, "STATISTICAL_ANOMALY", "HIGH", 
                    "Transaction amount deviates by >3 standard deviations (Z-Score: " + String.format("%.2f", zScore) + ").", 75.0);
        } else if (zScore > 2.0) {
            triggerAlert(profile, "STATISTICAL_ANOMALY", "MEDIUM", 
                    "Transaction amount deviates by >2 standard deviations (Z-Score: " + String.format("%.2f", zScore) + ").", 50.0);
        }
    }

    private void checkStructuring(UserRiskProfile profile, Integer userId) {
        LocalDateTime twentyFourHoursAgo = LocalDateTime.now().minusHours(24);
        BigDecimal min = new BigDecimal("8000");
        BigDecimal max = new BigDecimal("9999");
        
        long structuringCount = historyRepository.countStructuringTransactions(userId, twentyFourHoursAgo, min, max);

        if (structuringCount >= 3) {
            triggerAlert(profile, "STRUCTURING", "CRITICAL", 
                    "3+ transactions between $8000 and $9999 within 24h.", 100.0);
        }
    }

    private void checkIqrOutlier(UserRiskProfile profile, Integer userId, BigDecimal currentUsd) {
        List<BigDecimal> amounts = historyRepository.findRecentAmountUsdByUserId(userId, PageRequest.of(0, 50));
        if (amounts.size() < 10) return;

        List<Double> sorted = amounts.stream().map(BigDecimal::doubleValue).sorted().collect(Collectors.toList());
        int size = sorted.size();
        
        double q1 = sorted.get(size / 4);
        double q3 = sorted.get(size * 3 / 4);
        double iqr = q3 - q1;
        
        double upperFence = q3 + 1.5 * iqr;
        
        if (currentUsd.doubleValue() > upperFence) {
            triggerAlert(profile, "IQR_OUTLIER", "MEDIUM",
                    "Amount exceeds IQR upper fence " + String.format("%.2f", upperFence), 50.0);
        }
    }

    private void checkEscalatingSizes(UserRiskProfile profile, Integer userId, BigDecimal currentUsd) {
        LocalDateTime twentyFourHoursAgo = LocalDateTime.now().minusHours(24);
        TransactionHistory firstTx = historyRepository.findFirstByUserIdAndTimestampAfterOrderByTimestampAsc(userId, twentyFourHoursAgo);
        
        if (firstTx != null && !firstTx.getAmountUsd().equals(currentUsd)) {
            BigDecimal firstAmount = firstTx.getAmountUsd();
            BigDecimal lastTx = currentUsd;
            if (firstAmount.compareTo(BigDecimal.ZERO) > 0 && lastTx.divide(firstAmount, 2, RoundingMode.HALF_UP).compareTo(new BigDecimal("10.0")) > 0) {
                triggerAlert(profile, "ESCALATING_SIZES", "HIGH", 
                        "Transaction size increased by >10x within 24h. First: $" + firstAmount + ", Last: $" + lastTx, 75.0);
            }
        }
    }

    private void checkRateManipulation(UserRiskProfile profile, TradeSettledEvent event) {
        String rateKey = "rate:" + event.getFromCurrency() + ":" + event.getToCurrency();
        String cachedRateStr = redisTemplate.opsForValue().get(rateKey);
        
        if (cachedRateStr == null) {
            log.warn("Rate missing in Redis for {}, skipping rate check.", rateKey);
            return;
        }

        try {
            BigDecimal marketRate = new BigDecimal(cachedRateStr);
            BigDecimal tradeRate = event.getTradeRate();
            
            BigDecimal lowerBound = marketRate.multiply(new BigDecimal("0.90"));
            BigDecimal upperBound = marketRate.multiply(new BigDecimal("1.10"));
            
            if (tradeRate.compareTo(lowerBound) < 0 || tradeRate.compareTo(upperBound) > 0) {
                triggerAlert(profile, "WASH_TRADING", "HIGH", 
                        "Trade execution rate deviates >10% from market rate. Market: " + marketRate + ", Trade: " + tradeRate, 75.0);
            }
        } catch (Exception e) {
            log.error("Failed to parse cached rate: {}", e.getMessage());
        }
    }

    private void updateRiskLevel(UserRiskProfile profile) {
        BigDecimal vol = profile.getLifetimeVolume();
        if (vol.compareTo(new BigDecimal("100000")) > 0) {
            profile.setRiskLevel(RiskLevel.CRITICAL);
        } else if (vol.compareTo(new BigDecimal("50000")) > 0) {
            profile.setRiskLevel(RiskLevel.HIGH);
        } else if (vol.compareTo(new BigDecimal("10000")) > 0) {
            profile.setRiskLevel(RiskLevel.MEDIUM);
        }
        
        if (profile.getRiskScore() >= 100.0) {
            profile.setRiskLevel(RiskLevel.CRITICAL);
        } else if (profile.getRiskScore() >= 75.0) {
            profile.setRiskLevel(RiskLevel.HIGH);
        } else if (profile.getRiskScore() >= 50.0) {
            profile.setRiskLevel(RiskLevel.MEDIUM);
        }
    }

    private void triggerAlert(UserRiskProfile profile, String triggerEvent, String severity, String description, Double scoreDelta) {
        FraudAlert alert = FraudAlert.builder()
                .userId(profile.getUserId())
                .triggerEvent(triggerEvent)
                .description(description)
                .scoreDelta(scoreDelta)
                .build();
        alert = alertRepository.saveAndFlush(alert);

        profile.setRiskScore(profile.getRiskScore() + scoreDelta);
        profile.setTotalAlerts(profile.getTotalAlerts() + 1);

        if ("CRITICAL".equalsIgnoreCase(severity)) {
            profile.setIsFrozen(true);
            try {
                Map<String, Object> payload = new HashMap<>();
                payload.put("userId", profile.getUserId());
                payload.put("alertType", triggerEvent);
                payload.put("timestamp", LocalDateTime.now().toString());
                String json = objectMapper.writeValueAsString(payload);
                kafkaTemplate.send("fraud.account.frozen", json);
                log.warn("USER_FROZEN_CRITICAL | payload={}", json);
            } catch(Exception e) {
                log.error("Failed to send Kafka message for CRITICAL alert", e);
            }
        } else if (profile.getRiskScore() >= 100.0 && !profile.getIsFrozen()) {
            profile.setIsFrozen(true);
            kafkaTemplate.send("fraud.account.frozen", String.valueOf(profile.getUserId()));
            log.warn("USER_FROZEN_SCORE_100 | userId={}", profile.getUserId());
        }

        FraudAlertResponse response = toAlertResponse(alert);
        messagingTemplate.convertAndSend("/topic/fraud-alerts", response);
        log.info("ALERT_GENERATED | userId={} | event={} | delta={}", profile.getUserId(), triggerEvent, scoreDelta);
    }

    private BigDecimal convertToUsd(BigDecimal amount, String currency) {
        if ("USD".equalsIgnoreCase(currency)) return amount;
        
        String rateKey = "rate:" + currency + ":USD";
        String rateStr = redisTemplate.opsForValue().get(rateKey);
        if (rateStr != null) {
            try {
                return amount.multiply(new BigDecimal(rateStr)).setScale(2, RoundingMode.HALF_UP);
            } catch (Exception e) {
                // Ignore parsing errors
            }
        }
        return amount; // Fallback to 1:1 if rate unavailable
    }

    private UserRiskProfile getOrCreateProfile(Integer userId) {
        return profileRepository.findByUserId(userId).orElseGet(() -> {
            try {
                return profileRepository.saveAndFlush(UserRiskProfile.builder().userId(userId).build());
            } catch (org.springframework.dao.DataIntegrityViolationException e) {
                return profileRepository.findByUserId(userId)
                    .orElseThrow(() -> new RuntimeException("Could not get or create profile"));
            }
        });
    }

    @Override
    @Transactional
    public UserRiskProfileResponse getUserRiskProfile(Integer userId) {
        return toProfileResponse(getOrCreateProfile(userId));
    }

    @Override
    public List<FraudAlertResponse> getAlertsForUser(Integer userId) {
        return alertRepository.findByUserId(userId).stream()
                .map(this::toAlertResponse).collect(Collectors.toList());
    }

    @Override
    public List<FraudAlertResponse> getAllAlerts() {
        return alertRepository.findAll().stream()
                .map(this::toAlertResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional
    public UserRiskProfileResponse manuallyFreezeUser(Integer userId) {
        UserRiskProfile profile = getOrCreateProfile(userId);
        profile.setIsFrozen(true);
        profile.setRiskScore(100.0);
        profile.setRiskLevel(RiskLevel.CRITICAL);
        profileRepository.save(profile);
        kafkaTemplate.send("fraud.account.frozen", String.valueOf(userId));
        return toProfileResponse(profile);
    }

    @Override
    @Transactional
    public UserRiskProfileResponse manuallyUnfreezeUser(Integer userId) {
        UserRiskProfile profile = getOrCreateProfile(userId);
        profile.setIsFrozen(false);
        profile.setRiskScore(0.0);
        profile.setRiskLevel(RiskLevel.LOW);
        profileRepository.save(profile);
        kafkaTemplate.send("fraud.account.unfrozen", String.valueOf(userId));
        return toProfileResponse(profile);
    }

    @Override
    @Transactional
    public FraudAlertResponse updateAlertStatus(Long alertId, String status) {
        FraudAlert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found"));
        alert.setStatus(AlertStatus.valueOf(status.toUpperCase()));
        return toAlertResponse(alertRepository.save(alert));
    }

    private FraudAlertResponse toAlertResponse(FraudAlert a) {
        return FraudAlertResponse.builder()
                .id(a.getId())
                .userId(a.getUserId())
                .triggerEvent(a.getTriggerEvent())
                .description(a.getDescription())
                .scoreDelta(a.getScoreDelta())
                .status(a.getStatus())
                .createdAt(a.getCreatedAt())
                .updatedAt(a.getUpdatedAt())
                .build();
    }

    private UserRiskProfileResponse toProfileResponse(UserRiskProfile p) {
        return UserRiskProfileResponse.builder()
                .userId(p.getUserId())
                .riskScore(p.getRiskScore())
                .riskLevel(p.getRiskLevel())
                .totalAlerts(p.getTotalAlerts())
                .isFrozen(p.getIsFrozen())
                .lifetimeVolume(p.getLifetimeVolume())
                .createdAt(p.getCreatedAt())
                .updatedAt(p.getUpdatedAt())
                .build();
    }
}
