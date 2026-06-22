package com.fintech.ledger.service;

import com.fintech.ledger.repository.LedgerEntryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class LedgerReconciliationService {

    private final LedgerEntryRepository ledgerEntryRepository;
    private static final BigDecimal SYSTEM_INITIAL_BALANCE = new BigDecimal("999999999999.0000");
    private static final Integer SYSTEM_USER_ID = 1;

    @Scheduled(cron = "0 0 2 * * ?")
    @Transactional(readOnly = true)
    public void runDailyReconciliation() {
        log.info("RECONCILIATION_START | Initiating Ledger mathematical audit via Cron Job...");
        reconcile();
    }
    
    public void runManualReconciliation() {
        log.info("RECONCILIATION_START | Manual audit triggered via API.");
        reconcile();
    }

    private void reconcile() {
        log.info("[RECONCILIATION_SKIPPED] | Wallet repository moved to wallet-service due to DB separation. Please run reconciliation from wallet-service.");
    }
}
