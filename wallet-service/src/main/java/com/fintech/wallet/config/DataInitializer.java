package com.fintech.wallet.config;

import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

    private final WalletRepository walletRepository;

    // The SYSTEM account is always user ID 1 (created first by auth-service DataInitializer)
    private static final int SYSTEM_USER_ID = 1;

    // Only seed wallets for the primary trading currencies as specified
    private static final List<Currency> SYSTEM_CURRENCIES = List.of(Currency.USD, Currency.EUR, Currency.INR);

    @Override
    @Transactional
    public void run(String... args) {
        log.warn("=== ddl-auto=create is set. Change to 'update' in application.yml after first clean run! ===");

        for (Currency currency : SYSTEM_CURRENCIES) {
            if (walletRepository.findByUserIdAndCurrency(SYSTEM_USER_ID, currency).isEmpty()) {
                walletRepository.save(Wallet.builder()
                        .userId(SYSTEM_USER_ID)
                        .currency(currency)
                        .availableBalance(BigDecimal.ZERO)
                        .systemWallet(true)
                        .build());
                log.info("INIT | Created SYSTEM wallet | currency={} | balance=0.00", currency);
            }
        }

        log.info("=== Wallet Service initialization complete. SYSTEM account has {} commission wallets. ===", SYSTEM_CURRENCIES.size());
    }
}

