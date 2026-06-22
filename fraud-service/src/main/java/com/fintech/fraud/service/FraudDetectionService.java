package com.fintech.fraud.service;

import com.fintech.fraud.dto.*;

import java.util.List;

public interface FraudDetectionService {
    void analyzeTransaction(WalletEvent event);
    void handleTradeSettled(TradeSettledEvent event);
    
    UserRiskProfileResponse getUserRiskProfile(Integer userId);
    List<FraudAlertResponse> getAlertsForUser(Integer userId);
    List<FraudAlertResponse> getAllAlerts();
    
    UserRiskProfileResponse manuallyFreezeUser(Integer userId);
    UserRiskProfileResponse manuallyUnfreezeUser(Integer userId);
    FraudAlertResponse updateAlertStatus(Long alertId, String status);
}
