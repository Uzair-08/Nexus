package com.fintech.wallet.service.impl;

import com.fintech.wallet.client.LedgerServiceClient;
import com.fintech.wallet.constants.WalletConstants;
import com.fintech.wallet.dto.CreateWalletRequest;
import com.fintech.wallet.dto.DepositRequest;
import com.fintech.wallet.dto.TransferRequest;
import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.event.AuditEvent;
import com.fintech.wallet.event.ExecuteDepositCommand;
import com.fintech.wallet.exception.ResourceNotFoundException;
import com.fintech.wallet.repository.WalletRepository;
import com.fintech.wallet.service.WalletService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class WalletServiceImpl implements WalletService {

    private final WalletRepository walletRepository;
    private final LedgerServiceClient ledgerServiceClient;
    private final MessageSource messageSource;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final org.springframework.data.redis.core.StringRedisTemplate redisTemplate;

    @Override
    @Transactional
    public Wallet createWallet(Integer userId, CreateWalletRequest request) {
        log.debug("CREATE_WALLET | userId={} | currency={}", userId, request.getCurrency());
        checkFrozen(userId);

        if (userId.equals(WalletConstants.SYSTEM_USER_ID)) {
            log.warn("CREATE_WALLET REJECTED | reason=SYSTEM_USER | userId={}", userId);
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.wallet.system.creation.denied", null, Locale.getDefault()));
        }

        if (walletRepository.findByUserIdAndCurrency(userId, request.getCurrency()).isPresent()) {
            log.warn("CREATE_WALLET REJECTED | reason=DUPLICATE | userId={} | currency={}", userId, request.getCurrency());
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.wallet.already.exists", new Object[]{request.getCurrency()}, Locale.getDefault()));
        }

        Wallet wallet = walletRepository.save(Wallet.builder()
                .userId(userId)
                .currency(request.getCurrency())
                .availableBalance(BigDecimal.ZERO)
                .systemWallet(false)
                .build());
                
        kafkaTemplate.send("audit-events", AuditEvent.builder()
                .eventType("WALLET_CREATED")
                .sourceService("wallet-service")
                .username("User " + userId)
                .details("Created " + request.getCurrency() + " wallet (ID: " + wallet.getId() + ")")
                .timestamp(LocalDateTime.now())
                .build());
                
        log.info("CREATE_WALLET OK | userId={} | currency={} | walletId={}", userId, request.getCurrency(), wallet.getId());
        return wallet;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Wallet> getUserWallets(Integer userId) {
        log.debug("LIST_WALLETS | userId={}", userId);
        return walletRepository.findByUserId(userId);
    }

    @Override
    public List<Wallet> getAllWallets() {
        return walletRepository.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public Wallet getWallet(Integer walletId) {
        return walletRepository.findById(walletId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.wallet.not.found", new Object[]{walletId}, Locale.getDefault())));
    }

    @Override
    @Transactional
    public Wallet deposit(Integer userId, Integer walletId, DepositRequest request) {
        log.info("DEPOSIT BEGIN | userId={} | walletId={} | amount={} | method={}", userId, walletId, request.getAmount(), request.getPaymentMethod());
        checkFrozen(userId);

        Wallet userWallet = getWallet(walletId);
        validateOwnership(userId, userWallet);
        validateActive(userWallet);

        String refId = java.util.UUID.randomUUID().toString();

        ExecuteDepositCommand command = ExecuteDepositCommand.builder()
                .walletId(userWallet.getId())
                .amount(request.getAmount())
                .paymentMethod(request.getPaymentMethod())
                .referenceId(refId)
                .timestamp(java.time.LocalDateTime.now())
                .build();

        kafkaTemplate.send("deposit-commands", command);

        log.info("DEPOSIT COMMAND SENT | userId={} | walletId={} | amount={} | refId={}", userId, walletId, request.getAmount(), refId);
        return userWallet;
    }

    @Override
    @Transactional
    public Wallet withdraw(Integer userId, Integer walletId, BigDecimal amount) {
        log.info("WITHDRAW BEGIN | userId={} | walletId={} | amount={}", userId, walletId, amount);
        checkFrozen(userId);

        Wallet userWallet = walletRepository.findByIdWithLock(walletId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.wallet.not.found", new Object[]{walletId}, Locale.getDefault())));
        validateOwnership(userId, userWallet);
        validateActive(userWallet);

        if (userWallet.getAvailableBalance().compareTo(amount) < 0) {
            throw new IllegalArgumentException(messageSource.getMessage("error.wallet.insufficient.balance", null, Locale.getDefault()));
        }

        userWallet.setAvailableBalance(userWallet.getAvailableBalance().subtract(amount));
        walletRepository.save(userWallet);

        TransferRequest req = TransferRequest.builder()
                .fromWalletId(userWallet.getId())
                .toWalletId(null)
                .amount(amount)
                .description(messageSource.getMessage("wallet.description.withdrawal", null, Locale.getDefault()))
                .build();
        var resp = ledgerServiceClient.transfer(req);
        
        redisTemplate.opsForValue().set("processed_tx:" + userWallet.getId() + ":" + resp.getReferenceId(), "true", java.time.Duration.ofHours(1));
        log.info("WITHDRAW OK | userId={} | walletId={} | amount={} | refId={}", userId, walletId, amount, resp.getReferenceId());
        return userWallet;
    }

    @Override
    @Transactional
    public Wallet transferDirect(Integer userId, Integer fromWalletId, Integer destinationUserId, BigDecimal amount) {
        log.info("P2P TRANSFER | fromUser={} | fromWallet={} | toUser={} | amount={}", userId, fromWalletId, destinationUserId, amount);
        checkFrozen(userId);
        
        Wallet fromWallet = walletRepository.findByIdWithLock(fromWalletId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.wallet.not.found", new Object[]{fromWalletId}, Locale.getDefault())));
        if (!fromWallet.getUserId().equals(userId)) {
            throw new IllegalArgumentException(messageSource.getMessage("error.wallet.not.owner", null, Locale.getDefault()));
        }

        if (fromWallet.getAvailableBalance().compareTo(amount) < 0) {
            throw new IllegalArgumentException(messageSource.getMessage("error.wallet.insufficient.balance", null, Locale.getDefault()));
        }

        fromWallet.setAvailableBalance(fromWallet.getAvailableBalance().subtract(amount));
        walletRepository.save(fromWallet);

        // Get or Create destination wallet in the same currency
        Wallet toWallet = getOrCreateWallet(destinationUserId, fromWallet.getCurrency());

        // 0% Commission as requested
        log.info("P2P TRANSFER FEE | fee=0 | sending full amount={}", amount);

        // Execute Transfer via Ledger
        TransferRequest req = new TransferRequest();
        req.setFromWalletId(fromWallet.getId());
        req.setToWalletId(toWallet.getId());
        req.setAmount(amount);
        req.setDescription("Direct P2P Transfer");

        var resp = ledgerServiceClient.transfer(req);
        redisTemplate.opsForValue().set("processed_tx:" + fromWallet.getId() + ":" + resp.getReferenceId(), "true", java.time.Duration.ofHours(1));

        return fromWallet;
    }

    @Override
    @Transactional(readOnly = true)
    public Wallet findSystemWallet(Currency currency) {
        return walletRepository.findByCurrencyAndSystemWalletTrue(currency)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.wallet.system.missing", new Object[]{currency}, Locale.getDefault())));
    }

    @Override
    @Transactional
    public Wallet getOrCreateWallet(Integer userId, Currency currency) {
        return walletRepository.findByUserIdAndCurrencyWithLock(userId, currency)
                .orElseGet(() -> {
                    log.info("AUTO_CREATE_WALLET | userId={} | currency={}", userId, currency);
                    return walletRepository.save(Wallet.builder()
                            .userId(userId).currency(currency)
                            .availableBalance(BigDecimal.ZERO)
                            .systemWallet(false)
                            .active(true).build());
                });
    }

    @Override
    @Transactional
    public Wallet toggleFreeze(Integer walletId) {
        Wallet wallet = walletRepository.findByIdWithLock(walletId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        messageSource.getMessage("error.wallet.not.found.by.id", new Object[]{walletId}, Locale.getDefault())));
        boolean newState = !Boolean.TRUE.equals(wallet.getActive());
        wallet.setActive(newState);
        Wallet saved = walletRepository.save(wallet);
        log.info("TOGGLE_FREEZE | walletId={} | active={}", walletId, newState);
        return saved;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Currency, BigDecimal> getLiquidityMetrics() {
        return walletRepository.findAll().stream()
                .filter(w -> !Boolean.TRUE.equals(w.getSystemWallet()))
                .collect(Collectors.groupingBy(
                        Wallet::getCurrency,
                        Collectors.reducing(BigDecimal.ZERO, Wallet::getAvailableBalance, BigDecimal::add)
                ));
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Currency, BigDecimal> getRevenueMetrics() {
        // Revenue = balances in the SYSTEM account's wallets (commission accumulates here)
        return walletRepository.findAll().stream()
                .filter(w -> WalletConstants.SYSTEM_USER_ID == w.getUserId())
                .collect(Collectors.groupingBy(
                        Wallet::getCurrency,
                        Collectors.reducing(BigDecimal.ZERO, Wallet::getAvailableBalance, BigDecimal::add)
                ));
    }

    private void validateOwnership(Integer userId, Wallet wallet) {
        if (!wallet.getUserId().equals(userId)) {
            log.warn("OWNERSHIP CHECK FAILED | userId={} | walletId={} | walletOwner={}",
                    userId, wallet.getId(), wallet.getUserId());
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.wallet.ownership", null, Locale.getDefault()));
        }
    }

    private void validateActive(Wallet wallet) {
        if (!Boolean.TRUE.equals(wallet.getActive())) {
            log.warn("WALLET INACTIVE | walletId={}", wallet.getId());
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.wallet.frozen", null, Locale.getDefault()));
        }
    }

    private void checkFrozen(Integer userId) {
        if (Boolean.TRUE.equals(redisTemplate.opsForSet().isMember("frozen.accounts", String.valueOf(userId)))) {
            throw new IllegalArgumentException("Your account has been frozen pending fraud review. Please contact support@fintech.com or visit a branch.");
        }
    }
}
