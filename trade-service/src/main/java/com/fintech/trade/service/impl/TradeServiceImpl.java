package com.fintech.trade.service.impl;

import com.fintech.trade.client.WalletServiceClient;
import com.fintech.trade.constants.TradeConstants;
import com.fintech.trade.dto.*;
import com.fintech.trade.entity.Trade;
import com.fintech.trade.entity.TradeFill;
import com.fintech.trade.enums.TradeState;
import com.fintech.trade.exception.MarketDeviationException;
import com.fintech.trade.exception.ResourceNotFoundException;
import com.fintech.trade.exception.TradeStateException;
import com.fintech.trade.repository.TradeFillRepository;
import com.fintech.trade.repository.TradeRepository;
import com.fintech.trade.service.EscrowService;
import com.fintech.trade.service.TradeService;
import com.fintech.trade.event.ExecuteTransferCommand;
import com.fintech.trade.event.TradeExecutedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class TradeServiceImpl implements TradeService {

    private final TradeRepository tradeRepository;
    private final TradeFillRepository tradeFillRepository;
    private final WalletServiceClient walletServiceClient;
    private final com.fintech.trade.client.MarketOracleClient marketOracleClient;
    private final MessageSource messageSource;
    private final EntityMapper mapper;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final EscrowService escrowService;
    private final org.springframework.data.redis.core.StringRedisTemplate redisTemplate;

    @Override
    @Transactional
    public Trade createTrade(Integer sellerId, CreateTradeRequest req) {
        log.info("TRADE_CREATE BEGIN | sellerId={} | req={}", sellerId, req);
        checkFrozen(sellerId);

        String lockKey = "trade.create.lock." + sellerId;
        Boolean locked = redisTemplate.opsForValue().setIfAbsent(lockKey, "LOCKED", 5, java.util.concurrent.TimeUnit.SECONDS);
        if (Boolean.FALSE.equals(locked)) {
            throw new IllegalArgumentException("Trade creation in progress. Please wait a moment.");
        }

        try {
            WalletResponse sellerWallet = walletServiceClient.getOrCreateWallet(sellerId, req.getSellCurrency().name());
            if (sellerWallet == null) {
                throw new ResourceNotFoundException(
                        msg("error.wallet.not.found", req.getSellCurrency(), sellerId));
            }
            if (Boolean.FALSE.equals(sellerWallet.getActive())) {
                throw new IllegalArgumentException(
                        msg("error.wallet.frozen", req.getSellCurrency()));
            }
            if (sellerWallet.getAvailableBalance().compareTo(req.getSellAmount()) < 0) {
                log.warn("TRADE_CREATE REJECTED | reason=INSUFFICIENT_FUNDS | sellerId={} | available={} | requested={}",
                        sellerId, sellerWallet.getAvailableBalance(), req.getSellAmount());
                throw new IllegalArgumentException("Insufficient balance to create this trade");
            }
            if (req.getSellCurrency() == req.getBuyCurrency()) {
                log.warn("TRADE_CREATE REJECTED | reason=SAME_CURRENCY | sellerId={}", sellerId);
                throw new IllegalArgumentException(msg("error.currency.same"));
            }

            if (req.getTradeType() == com.fintech.trade.enums.TradeType.ESCROW) {
                if (req.getPaymentDetails() == null || req.getPaymentDetails().trim().isEmpty()) {
                    throw new IllegalArgumentException("Payment details must be provided for Escrow trades.");
                }
            }

            try {
                MarketOracleResponse oracleResponse = marketOracleClient.getLatestRates(req.getSellCurrency().name());
                BigDecimal marketRate = oracleResponse.getRates().get(req.getBuyCurrency().name());
                if (marketRate != null) {
                    BigDecimal lowerBound = marketRate.multiply(new BigDecimal("0.95"));
                    BigDecimal upperBound = marketRate.multiply(new BigDecimal("1.05"));
                    if (req.getExchangeRate().compareTo(lowerBound) < 0 || req.getExchangeRate().compareTo(upperBound) > 0) {
                        log.warn("TRADE_CREATE REJECTED | reason=MARKET_DEVIATION | requestedRate={} | marketRate={}", req.getExchangeRate(), marketRate);
                        throw new MarketDeviationException(msg("error.market.deviation", marketRate));
                    }
                }
            } catch (MarketDeviationException ex) {
                throw ex;
            } catch (Exception ex) {
                log.error("ORACLE API FAILURE | Skipping bounds check. message={}", ex.getMessage());
            }

            BigDecimal buyAmount = req.getSellAmount()
                    .multiply(req.getExchangeRate())
                    .setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);

            Trade trade = tradeRepository.save(Trade.builder()
                    .sellerId(sellerId)
                    .sellCurrency(req.getSellCurrency())
                    .buyCurrency(req.getBuyCurrency())
                    .sellAmount(req.getSellAmount())
                    .remainingAmount(req.getSellAmount())
                    .buyAmount(buyAmount)
                    .exchangeRate(req.getExchangeRate())
                    .state(TradeState.OPEN)
                    .type(req.getTradeType() != null ? req.getTradeType() : com.fintech.trade.enums.TradeType.DIRECT)
                    .paymentDetails(req.getPaymentDetails())
                    .allowPartialFill(req.getAllowPartialFill() == null || req.getAllowPartialFill())
                    .expiresAt(LocalDateTime.now().plusHours(req.getExpirationHours() != null ? req.getExpirationHours() : 48))
                    .build());

            WalletResponse systemWallet = walletServiceClient.getOrCreateWallet(TradeConstants.SYSTEM_USER_ID, req.getSellCurrency().name());
            kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                    .fromWalletId(sellerWallet.getId())
                    .toWalletId(systemWallet.getId())
                    .amount(req.getSellAmount())
                    .description("Trade Offer Creation Lock: " + req.getSellAmount() + " " + req.getSellCurrency())
                    .tradeId(trade.getId())
                    .build());

            log.info("TRADE_CREATE OK | tradeId={} | sellerId={} | {}→{} | sellAmount={} | buyAmount={}",
                    trade.getId(), sellerId, req.getSellCurrency(), req.getBuyCurrency(), req.getSellAmount(), buyAmount);
            return trade;
        } finally {
            redisTemplate.delete(lockKey);
        }
    }

    @Override
    @Transactional
    public Trade acceptTrade(Integer buyerId, Integer tradeId) {
        log.info("TRADE_ACCEPT BEGIN | buyerId={} | tradeId={}", buyerId, tradeId);
        checkFrozen(buyerId);

        Trade trade = findTrade(tradeId);
        if (trade.getState() != TradeState.OPEN && trade.getState() != TradeState.PARTIALLY_FILLED) {
            log.warn("TRADE_ACCEPT REJECTED | reason=INVALID_STATE | tradeId={} | state={}", tradeId, trade.getState());
            throw new TradeStateException(msg("error.trade.not.open", trade.getState()));
        }
        if (trade.getSellerId().equals(buyerId)) {
            log.warn("TRADE_ACCEPT REJECTED | reason=SELF_TRADE | tradeId={}", tradeId);
            throw new IllegalArgumentException(msg("error.trade.self.accept"));
        }

        PartialAcceptRequest fullFill = new PartialAcceptRequest();
        fullFill.setFillAmount(trade.getRemainingAmount());
        partialAcceptTrade(buyerId, tradeId, fullFill);

        return findTrade(tradeId);
    }

    @Override
    @Transactional
    public TradeFill partialAcceptTrade(Integer buyerId, Integer tradeId, PartialAcceptRequest req) {
        log.info("TRADE_PARTIAL_ACCEPT BEGIN | buyerId={} | tradeId={} | fillAmount={}", buyerId, tradeId, req.getFillAmount());
        checkFrozen(buyerId);

        Trade trade = tradeRepository.findByIdWithLock(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException(msg("error.trade.not.found", tradeId)));

        if (trade.getState() != TradeState.OPEN && trade.getState() != TradeState.PARTIALLY_FILLED) {
            log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=INVALID_STATE | tradeId={} | state={}", tradeId, trade.getState());
            throw new TradeStateException(msg("error.trade.not.fillable", trade.getState()));
        }
        if (trade.getSellerId().equals(buyerId)) {
            log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=SELF_FILL | tradeId={}", tradeId);
            throw new IllegalArgumentException(msg("error.trade.self.fill"));
        }

        BigDecimal fillAmount = req.getFillAmount();

        // Enforce full-fill-only constraint
        if (Boolean.FALSE.equals(trade.getAllowPartialFill())) {
            if (fillAmount.compareTo(trade.getRemainingAmount()) != 0) {
                log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=FULL_FILL_REQUIRED | tradeId={} | required={} | requested={}",
                        tradeId, trade.getRemainingAmount(), fillAmount);
                throw new IllegalArgumentException(msg("error.trade.full.fill.required", trade.getRemainingAmount(), trade.getSellCurrency()));
            }
        }

        BigDecimal fivePercent = trade.getSellAmount()
                .multiply(new BigDecimal("0.05"))
                .setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);

        BigDecimal remainder = fillAmount.remainder(fivePercent);
        // Allow a tiny tolerance for floating point conversions if needed, but exact is preferred.
        // For BigDecimal, remainder should be exactly 0, or very close to fivePercent or 0.
        BigDecimal epsilon = new BigDecimal("0.0001");
        if (remainder.compareTo(epsilon) > 0 && fivePercent.subtract(remainder).compareTo(epsilon) > 0) {
            log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=NOT_FIVE_PERCENT_MULTIPLE | tradeId={} | fillAmount={} | 5%={}",
                    tradeId, fillAmount, fivePercent);
            throw new IllegalArgumentException(msg("error.trade.fill.not.multiple.of.5.percent", fivePercent));
        }

        if (fillAmount.compareTo(trade.getRemainingAmount()) > 0) {
            log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=EXCEEDS_REMAINING | tradeId={} | fillAmount={} | remaining={}",
                    tradeId, fillAmount, trade.getRemainingAmount());
            throw new IllegalArgumentException(msg("error.trade.fill.exceeds.remaining", fillAmount, trade.getRemainingAmount()));
        }

        BigDecimal proportionalBuyAmount = fillAmount
                .multiply(trade.getExchangeRate())
                .setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);

        if (trade.getType() == com.fintech.trade.enums.TradeType.ESCROW) {
            // For ESCROW trades: lock the seller's funds. Buyer pays externally, then seller confirms.
            if (fillAmount.compareTo(trade.getRemainingAmount()) != 0) {
                throw new IllegalArgumentException("Escrow trades must be fully accepted in one transaction.");
            }

            // Lock the seller's funds via EscrowService
            escrowService.createEscrow(tradeId, trade.getSellerId(), buyerId, fillAmount, proportionalBuyAmount, trade.getSellCurrency(), trade.getBuyCurrency(), trade.getPaymentDetails());

            TradeFill fill = tradeFillRepository.save(TradeFill.builder()
                    .trade(trade)
                    .buyerId(buyerId)
                    .fillAmount(fillAmount)
                    .buyAmountPaid(proportionalBuyAmount)
                    .build());

            trade.setRemainingAmount(BigDecimal.ZERO);
            trade.setBuyerId(buyerId);
            trade.setState(TradeState.COMPLETED); // Offer closed; lifecycle continues in escrow
            tradeRepository.save(trade);

            log.info("TRADE_ACCEPT ESCROW OK | tradeId={} | FULLY FILLED | fillId={}", tradeId, fill.getId());
            return fill;
        }

        // --- INTERNAL SPOT LOGIC ---
        WalletResponse buyerPayWallet = walletServiceClient.getOrCreateWallet(buyerId, trade.getBuyCurrency().name());
        if (buyerPayWallet == null || Boolean.FALSE.equals(buyerPayWallet.getActive())) {
            throw new IllegalArgumentException(msg("error.buyer.wallet.frozen", trade.getBuyCurrency()));
        }
        if (buyerPayWallet.getAvailableBalance().compareTo(proportionalBuyAmount) < 0) {
            log.warn("TRADE_PARTIAL_ACCEPT REJECTED | reason=BUYER_INSUFFICIENT_FUNDS | buyerId={} | need={} | have={}",
                    buyerId, proportionalBuyAmount, buyerPayWallet.getAvailableBalance());
            throw new IllegalArgumentException(msg("error.trade.buyer.insufficient.funds",
                    proportionalBuyAmount, trade.getBuyCurrency(),
                    buyerPayWallet.getAvailableBalance(), trade.getBuyCurrency()));
        }

        WalletResponse sellerSellWallet = walletServiceClient.getOrCreateWallet(trade.getSellerId(), trade.getSellCurrency().name());
        if (sellerSellWallet == null || Boolean.FALSE.equals(sellerSellWallet.getActive())) {
            throw new IllegalArgumentException(msg("error.seller.wallet.frozen", trade.getSellCurrency()));
        }

        WalletResponse buyerReceiveWallet = walletServiceClient.getOrCreateWallet(buyerId, trade.getSellCurrency().name());
        WalletResponse sellerReceiveWallet = walletServiceClient.getOrCreateWallet(trade.getSellerId(), trade.getBuyCurrency().name());
        if (buyerReceiveWallet == null || sellerReceiveWallet == null) {
            throw new IllegalArgumentException(msg("error.recipient.wallets.missing"));
        }

        WalletResponse systemSellWallet = walletServiceClient.getOrCreateWallet(TradeConstants.SYSTEM_USER_ID, trade.getSellCurrency().name());
        WalletResponse systemBuyWallet = walletServiceClient.getOrCreateWallet(TradeConstants.SYSTEM_USER_ID, trade.getBuyCurrency().name());

        BigDecimal userRate = new BigDecimal("0.999");
        BigDecimal minTransfer = new BigDecimal("0.01");

        BigDecimal buyerPayout = fillAmount.multiply(userRate).setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);
        BigDecimal buyerCommission = fillAmount.subtract(buyerPayout);

        BigDecimal sellerPayout = proportionalBuyAmount.multiply(userRate).setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);
        BigDecimal sellerCommission = proportionalBuyAmount.subtract(sellerPayout);

        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(systemSellWallet.getId())
                .toWalletId(buyerReceiveWallet.getId())
                .amount(buyerPayout)
                .description(msg("trade.description.partial.buyer.payout", tradeId, fillAmount))
                .tradeId(tradeId)
                .build());

        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(buyerPayWallet.getId())
                .toWalletId(sellerReceiveWallet.getId())
                .amount(sellerPayout)
                .description(msg("trade.description.partial.seller.payout", tradeId, fillAmount))
                .tradeId(tradeId)
                .build());

        if (sellerCommission.compareTo(minTransfer) >= 0) {
            kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                    .fromWalletId(buyerPayWallet.getId())
                    .toWalletId(systemBuyWallet.getId())
                    .amount(sellerCommission)
                    .description(msg("trade.description.partial.commission", tradeId, fillAmount))
                    .tradeId(tradeId)
                    .build());
        }

        TradeFill fill = tradeFillRepository.save(TradeFill.builder()
                .trade(trade)
                .buyerId(buyerId)
                .fillAmount(fillAmount)
                .buyAmountPaid(proportionalBuyAmount)
                .build());

        BigDecimal newRemaining = trade.getRemainingAmount().subtract(fillAmount);
        trade.setRemainingAmount(newRemaining);
        trade.setBuyerId(buyerId);

        if (newRemaining.compareTo(BigDecimal.ZERO) <= 0) {
            trade.setState(TradeState.COMPLETED);
            log.info("TRADE_PARTIAL_ACCEPT OK | tradeId={} | FULLY FILLED | fillId={}", tradeId, fill.getId());
        } else {
            trade.setState(TradeState.PARTIALLY_FILLED);
            log.info("TRADE_PARTIAL_ACCEPT OK | tradeId={} | remaining={} | fillId={}", tradeId, newRemaining, fill.getId());
        }

        tradeRepository.save(trade);
        
        TradeExecutedEvent event = TradeExecutedEvent.builder()
                .tradeId(tradeId)
                .sellerId(trade.getSellerId())
                .buyerId(buyerId)
                .sellCurrency(trade.getSellCurrency().name())
                .buyCurrency(trade.getBuyCurrency().name())
                .amountFilled(fillAmount)
                .price(trade.getExchangeRate())
                .executedAt(LocalDateTime.now())
                .build();
                
        kafkaTemplate.send("live-trades", event);
        
        com.fintech.trade.dto.events.TradeSettledEvent settledEvent = com.fintech.trade.dto.events.TradeSettledEvent.builder()
                .tradeId(tradeId)
                .sellerId(trade.getSellerId())
                .buyerId(buyerId)
                .tradeRate(trade.getExchangeRate())
                .fromCurrency(trade.getSellCurrency())
                .toCurrency(trade.getBuyCurrency())
                .fromAmount(fillAmount)
                .toAmount(proportionalBuyAmount)
                .tradeType(trade.getType())
                .settlementTimestamp(LocalDateTime.now())
                .build();
        kafkaTemplate.send("trade.settled", settledEvent);
        
        return fill;
    }

    @Override
    @Transactional
    public Trade updateTrade(Integer userId, Integer tradeId, UpdateTradeRequest req) {
        log.info("TRADE_UPDATE BEGIN | userId={} | tradeId={}", userId, tradeId);
        checkFrozen(userId);

        Trade trade = findTrade(tradeId);
        if (trade.getState() != TradeState.OPEN) {
            throw new TradeStateException(msg("error.trade.update.not.open"));
        }
        if (!trade.getSellerId().equals(userId)) {
            throw new IllegalArgumentException(msg("error.trade.update.not.seller"));
        }

        WalletResponse sellerWallet = walletServiceClient.getOrCreateWallet(userId, trade.getSellCurrency().name());
        if (sellerWallet != null && sellerWallet.getAvailableBalance().compareTo(req.getSellAmount()) < 0) {
            log.warn("TRADE_UPDATE REJECTED | reason=INSUFFICIENT_FUNDS | userId={} | available={} | requested={}",
                    userId, sellerWallet.getAvailableBalance(), req.getSellAmount());
            throw new IllegalArgumentException("Insufficient balance to update this trade");
        }

        trade.setSellAmount(req.getSellAmount());
        trade.setRemainingAmount(req.getSellAmount());
        trade.setExchangeRate(req.getExchangeRate());
        BigDecimal buyAmount = req.getSellAmount()
                .multiply(req.getExchangeRate())
                .setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);
        trade.setBuyAmount(buyAmount);

        Trade saved = tradeRepository.save(trade);
        log.info("TRADE_UPDATE OK | tradeId={} | newSellAmount={} | newBuyAmount={}", tradeId, req.getSellAmount(), buyAmount);
        return saved;
    }

    @Override
    @Transactional
    public void deleteTrade(Integer userId, Integer tradeId) {
        log.info("TRADE_DELETE BEGIN | userId={} | tradeId={}", userId, tradeId);
        checkFrozen(userId);

        Trade trade = findTrade(tradeId);
        if (trade.getState() != TradeState.OPEN) {
            throw new TradeStateException(msg("error.trade.delete.not.open"));
        }
        if (!trade.getSellerId().equals(userId)) {
            throw new IllegalArgumentException(msg("error.trade.delete.not.seller"));
        }

        WalletResponse sellerWallet = walletServiceClient.getOrCreateWallet(trade.getSellerId(), trade.getSellCurrency().name());
        WalletResponse systemWallet = walletServiceClient.getOrCreateWallet(TradeConstants.SYSTEM_USER_ID, trade.getSellCurrency().name());
        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(systemWallet.getId())
                .toWalletId(sellerWallet.getId())
                .amount(trade.getRemainingAmount())
                .description("Trade Cancel Refund: Trade #" + tradeId)
                .tradeId(tradeId)
                .build());

        tradeRepository.delete(trade);
        log.info("TRADE_DELETE OK | tradeId={} | by={}", tradeId, userId);
    }

    @Override
    @Transactional(readOnly = true)
    public Trade findTrade(Integer tradeId) {
        return tradeRepository.findById(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException(msg("error.trade.not.found", tradeId)));
    }

    @Override
    @Transactional(readOnly = true)
    public TradeResponse findTradeWithFills(Integer tradeId) {
        Trade trade = findTrade(tradeId);
        TradeResponse response = mapper.toTradeResponse(trade);
        List<TradeFillResponse> fills = tradeFillRepository.findByTradeIdOrderByCreatedAtAsc(tradeId)
                .stream()
                .map(mapper::toTradeFillResponse)
                .collect(Collectors.toList());
        response.setFills(fills);
        return response;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TradeResponse> getOpenTrades(String sellCurrency, String buyCurrency, String type, Pageable pageable) {
        com.fintech.trade.enums.Currency sCurr = (sellCurrency != null && !sellCurrency.trim().isEmpty()) ? com.fintech.trade.enums.Currency.valueOf(sellCurrency) : null;
        com.fintech.trade.enums.Currency bCurr = (buyCurrency != null && !buyCurrency.trim().isEmpty()) ? com.fintech.trade.enums.Currency.valueOf(buyCurrency) : null;
        com.fintech.trade.enums.TradeType tType = null;
        if (type != null && !type.trim().isEmpty()) {
            try { tType = com.fintech.trade.enums.TradeType.valueOf(type.toUpperCase()); } catch (IllegalArgumentException ignored) {}
        }
        return tradeRepository.findActiveMarketTradesFiltered(sCurr, bCurr, tType, pageable).map(trade -> {
            TradeResponse response = mapper.toTradeResponse(trade);
            List<TradeFillResponse> fills = tradeFillRepository.findByTradeIdOrderByCreatedAtAsc(trade.getId())
                    .stream().map(mapper::toTradeFillResponse).collect(Collectors.toList());
            response.setFills(fills);
            return response;
        });
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TradeResponse> getAllTrades(Pageable pageable) {
        return tradeRepository.findAll(pageable).map(trade -> {
            TradeResponse response = mapper.toTradeResponse(trade);
            List<TradeFillResponse> fills = tradeFillRepository.findByTradeIdOrderByCreatedAtAsc(trade.getId())
                    .stream().map(mapper::toTradeFillResponse).collect(Collectors.toList());
            response.setFills(fills);
            return response;
        });
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TradeResponse> getUserTrades(Integer userId, Pageable pageable) {
        return tradeRepository.findUserTradesCustomOrdered(userId, pageable).map(trade -> {
            TradeResponse response = mapper.toTradeResponse(trade);
            List<TradeFillResponse> fills = tradeFillRepository.findByTradeIdOrderByCreatedAtAsc(trade.getId())
                    .stream().map(mapper::toTradeFillResponse).collect(Collectors.toList());
            response.setFills(fills);
            return response;
        });
    }

    @Override
    @Transactional(readOnly = true)
    public List<TradeFillResponse> getFills(Integer tradeId) {
        findTrade(tradeId);
        return tradeFillRepository.findByTradeIdOrderByCreatedAtAsc(tradeId)
                .stream()
                .map(mapper::toTradeFillResponse)
                .collect(Collectors.toList());
    }

    @Override
    public MarketOracleResponse getOracleRates(String base) {
        return marketOracleClient.getLatestRates(base);
    }

    @Override
    public ConversionPreviewResponse previewConversion(String fromCurrency, String toCurrency, BigDecimal amount) {
        log.info("PREVIEW_CONVERSION | from={} | to={} | amount={}", fromCurrency, toCurrency, amount);
        
        if (fromCurrency.equalsIgnoreCase(toCurrency)) {
            return ConversionPreviewResponse.builder()
                    .fromCurrency(fromCurrency)
                    .toCurrency(toCurrency)
                    .rate(BigDecimal.ONE)
                    .expectedAmount(amount)
                    .build();
        }

        MarketOracleResponse oracleResponse = marketOracleClient.getLatestRates(fromCurrency);
        BigDecimal rate = oracleResponse.getRates().get(toCurrency);

        if (rate == null) {
            log.warn("PREVIEW_CONVERSION FAILED | No rate found for {} to {}", fromCurrency, toCurrency);
            throw new IllegalArgumentException(messageSource.getMessage("error.market.deviation", new Object[]{null}, Locale.getDefault()));
        }

        BigDecimal expectedAmount = amount.multiply(rate).setScale(TradeConstants.CURRENCY_SCALE, RoundingMode.HALF_UP);

        return ConversionPreviewResponse.builder()
                .fromCurrency(fromCurrency)
                .toCurrency(toCurrency)
                .rate(rate)
                .expectedAmount(expectedAmount)
                .build();
    }

    @Override
    public TradeSummaryResponse getTradeSummary(Integer userId) {
        long activeCount = tradeRepository.countActiveTradesByUserId(userId);
        long escrowCount = tradeRepository.countEscrowedTradesByUserId(userId);

        LocalDateTime thirtyDaysAgo = LocalDateTime.now().minusDays(30);
        List<Trade> settledTrades = tradeRepository.findSettledTradesByUserIdSince(userId, thirtyDaysAgo);

        BigDecimal volumeUsd = BigDecimal.ZERO;
        MarketOracleResponse oracleResponse = getOracleRates("USD");

        for (Trade t : settledTrades) {
            if (t.getSellerId().equals(userId)) {
                // User sold `sellCurrency`
                BigDecimal rate = oracleResponse.getRates().get(t.getSellCurrency().name());
                if (rate != null && rate.compareTo(BigDecimal.ZERO) > 0) {
                    volumeUsd = volumeUsd.add(t.getSellAmount().divide(rate, 2, RoundingMode.HALF_UP));
                }
            } else if (t.getBuyerId().equals(userId)) {
                // User bought `buyCurrency`
                BigDecimal rate = oracleResponse.getRates().get(t.getBuyCurrency().name());
                if (rate != null && rate.compareTo(BigDecimal.ZERO) > 0) {
                    volumeUsd = volumeUsd.add(t.getBuyAmount().divide(rate, 2, RoundingMode.HALF_UP));
                }
            }
        }

        return TradeSummaryResponse.builder()
                .activeTradesCount(activeCount)
                .pendingEscrowCount(escrowCount)
                .thirtyDayVolumeUsd(volumeUsd)
                .build();
    }

    private String msg(String key, Object... args) {
        return messageSource.getMessage(key, args, Locale.getDefault());
    }

    private void checkFrozen(Integer userId) {
        if (Boolean.TRUE.equals(redisTemplate.opsForSet().isMember("frozen.accounts", String.valueOf(userId)))) {
            throw new IllegalArgumentException("Account frozen pending fraud review. Please contact support.");
        }
    }
}
