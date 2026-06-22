package com.fintech.trade.service.impl;

import com.fintech.trade.client.WalletServiceClient;
import com.fintech.trade.constants.TradeConstants;
import com.fintech.trade.dto.*;
import com.fintech.trade.entity.Escrow;
import com.fintech.trade.enums.Currency;
import com.fintech.trade.enums.EscrowState;
import com.fintech.trade.event.ExecuteTransferCommand;
import com.fintech.trade.exception.ResourceNotFoundException;
import com.fintech.trade.repository.EscrowRepository;
import com.fintech.trade.service.EscrowService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class EscrowServiceImpl implements EscrowService {

    private final EscrowRepository escrowRepository;
    private final WalletServiceClient walletServiceClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final com.fintech.trade.repository.TradeRepository tradeRepository;

    private static final int ESCROW_USER_ID = 3; // Dedicated escrow system user

    @Override
    @Transactional
    public Escrow createEscrow(Integer tradeId, Integer sellerId, Integer buyerId,
                               BigDecimal sellerAmount, BigDecimal buyerAmount,
                               Currency sellCurrency, Currency buyCurrency, String paymentDetails) {

        log.info("ESCROW_CREATE BEGIN | tradeId={} | sellerId={} | buyerId={}", tradeId, sellerId, buyerId);

        WalletResponse escrowSellWallet = walletServiceClient.getOrCreateWallet(ESCROW_USER_ID, sellCurrency.name());
        WalletResponse sellerWallet = walletServiceClient.getOrCreateWallet(sellerId, sellCurrency.name());

        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(sellerWallet.getId())
                .toWalletId(escrowSellWallet.getId())
                .amount(sellerAmount)
                .description("Escrow lock: Trade #" + tradeId + " seller funds")
                .tradeId(tradeId)
                .build());

        Escrow escrow = escrowRepository.save(Escrow.builder()
                .tradeId(tradeId)
                .sellerId(sellerId)
                .buyerId(buyerId)
                .escrowSellWalletId(escrowSellWallet.getId())
                .sellerAmount(sellerAmount)
                .buyerAmount(buyerAmount)
                .sellCurrency(sellCurrency)
                .buyCurrency(buyCurrency)
                .paymentDetails(paymentDetails)
                .state(EscrowState.ESCROWED)
                .expiresAt(LocalDateTime.now().plusHours(48))
                .build());

        log.info("ESCROW_CREATE OK | escrowId={} | tradeId={}", escrow.getId(), tradeId);
        return escrow;
    }

    @Override
    @Transactional(readOnly = true)
    public EscrowResponse getEscrow(Integer tradeId) {
        Escrow escrow = escrowRepository.findByTradeId(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException("No escrow found for trade #" + tradeId));
        return toResponse(escrow);
    }

    @Override
    @Transactional
    public EscrowResponse markAsPaid(Integer tradeId, Integer buyerId) {
        Escrow escrow = escrowRepository.findByTradeId(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException("No escrow found for trade #" + tradeId));

        if (escrow.getState() != EscrowState.ESCROWED) {
            throw new IllegalArgumentException("Escrow is not in ESCROWED state");
        }
        if (!escrow.getBuyerId().equals(buyerId)) {
            throw new IllegalArgumentException("Only the buyer can mark as paid");
        }

        escrow.setState(EscrowState.BUYER_PAID);
        escrowRepository.save(escrow);
        log.info("ESCROW_MARKED_PAID | escrowId={} | tradeId={}", escrow.getId(), tradeId);
        return toResponse(escrow);
    }

    @Override
    @Transactional
    public EscrowResponse confirmEscrow(Integer tradeId, Integer userId) {
        Escrow escrow = escrowRepository.findByTradeId(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException("No escrow found for trade #" + tradeId));

        if (escrow.getState() != EscrowState.BUYER_PAID && escrow.getState() != EscrowState.ESCROWED) {
            throw new IllegalArgumentException("Escrow is not in a valid state to be confirmed");
        }
        if (!escrow.getSellerId().equals(userId)) {
            throw new IllegalArgumentException("Only the seller can confirm the escrow");
        }

        // Release funds: seller's currency goes to buyer, taking commission
        releaseFunds(escrow);

        escrow.setState(EscrowState.SETTLED);
        escrowRepository.save(escrow);
        
        com.fintech.trade.entity.Trade trade = tradeRepository.findById(tradeId).orElse(null);
        if (trade != null) {
            com.fintech.trade.dto.events.TradeSettledEvent settledEvent = com.fintech.trade.dto.events.TradeSettledEvent.builder()
                    .tradeId(tradeId)
                    .sellerId(escrow.getSellerId())
                    .buyerId(escrow.getBuyerId())
                    .tradeRate(trade.getExchangeRate())
                    .fromCurrency(escrow.getSellCurrency())
                    .toCurrency(escrow.getBuyCurrency())
                    .fromAmount(escrow.getSellerAmount())
                    .toAmount(escrow.getBuyerAmount())
                    .tradeType(trade.getType())
                    .settlementTimestamp(LocalDateTime.now())
                    .build();
            kafkaTemplate.send("trade.settled", settledEvent);
        }

        log.info("ESCROW_SETTLED | escrowId={} | tradeId={}", escrow.getId(), tradeId);
        return toResponse(escrow);
    }

    @Override
    @Transactional
    public EscrowResponse disputeEscrow(Integer tradeId, Integer userId, DisputeRequest request) {
        Escrow escrow = escrowRepository.findByTradeId(tradeId)
                .orElseThrow(() -> new ResourceNotFoundException("No escrow found for trade #" + tradeId));

        if (escrow.getState() != EscrowState.ESCROWED && escrow.getState() != EscrowState.BUYER_PAID) {
            throw new IllegalArgumentException("Escrow is not in a valid state to be disputed");
        }
        if (!escrow.getBuyerId().equals(userId) && !escrow.getSellerId().equals(userId)) {
            throw new IllegalArgumentException("You are not part of this escrow");
        }

        escrow.setState(EscrowState.DISPUTED);
        escrow.setDisputeReason(request.getReason());
        escrow.setDisputeEvidence(request.getEvidence());
        escrow.setDisputedBy(userId);
        escrowRepository.save(escrow);

        log.info("ESCROW_DISPUTED | escrowId={} | tradeId={} | by={}", escrow.getId(), tradeId, userId);
        return toResponse(escrow);
    }

    @Override
    @Transactional
    public EscrowResponse arbitrate(Integer escrowId, Integer adminId, ArbitrateRequest request) {
        Escrow escrow = escrowRepository.findById(escrowId)
                .orElseThrow(() -> new ResourceNotFoundException("Escrow not found"));

        if (escrow.getState() != EscrowState.DISPUTED) {
            throw new IllegalArgumentException("Escrow is not in DISPUTED state");
        }

        switch (request.getAction().toUpperCase()) {
            case "RELEASE_TO_BUYER" -> releaseFunds(escrow);
            case "REFUND_TO_SELLER" -> refundFunds(escrow);
            case "SPLIT" -> splitFunds(escrow);
            default -> throw new IllegalArgumentException("Invalid action. Use: RELEASE_TO_BUYER, REFUND_TO_SELLER, or SPLIT");
        }

        escrow.setState(EscrowState.RESOLVED);
        escrow.setResolvedBy(adminId);
        escrow.setResolution(request.getResolution());
        escrow.setResolutionAction(request.getAction().toUpperCase());
        escrowRepository.save(escrow);

        log.info("ESCROW_RESOLVED | escrowId={} | action={} | by={}", escrowId, request.getAction(), adminId);
        return toResponse(escrow);
    }

    @Override
    @Transactional(readOnly = true)
    public List<EscrowResponse> getDisputes() {
        return escrowRepository.findByState(EscrowState.DISPUTED).stream()
                .map(this::toResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<EscrowResponse> getUserEscrows(Integer userId) {
        return escrowRepository.findBySellerIdOrBuyerIdOrderByCreatedAtDesc(userId, userId).stream()
                .map(this::toResponse).collect(Collectors.toList());
    }

    // --- Fund Movement ---

    private void releaseFunds(Escrow escrow) {
        // Seller's currency from escrow → buyer (with commission deduction)
        WalletResponse buyerReceiveWallet = walletServiceClient.getOrCreateWallet(escrow.getBuyerId(), escrow.getSellCurrency().name());
        WalletResponse systemSellWallet = walletServiceClient.getOrCreateWallet(TradeConstants.SYSTEM_USER_ID, escrow.getSellCurrency().name());
        
        BigDecimal userRate = new BigDecimal("0.999");
        BigDecimal buyerPayout = escrow.getSellerAmount().multiply(userRate).setScale(8, java.math.RoundingMode.HALF_UP);
        BigDecimal sellerCommission = escrow.getSellerAmount().subtract(buyerPayout);

        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(escrow.getEscrowSellWalletId())
                .toWalletId(buyerReceiveWallet.getId())
                .amount(buyerPayout)
                .description("Escrow release: Trade #" + escrow.getTradeId() + " to buyer")
                .tradeId(escrow.getTradeId())
                .build());

        if (sellerCommission.compareTo(BigDecimal.ZERO) > 0) {
            kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                    .fromWalletId(escrow.getEscrowSellWalletId())
                    .toWalletId(systemSellWallet.getId())
                    .amount(sellerCommission)
                    .description("Escrow commission: Trade #" + escrow.getTradeId())
                    .tradeId(escrow.getTradeId())
                    .build());
        }
    }

    private void refundFunds(Escrow escrow) {
        // Return seller's currency back to seller
        WalletResponse sellerWallet = walletServiceClient.getOrCreateWallet(escrow.getSellerId(), escrow.getSellCurrency().name());
        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(escrow.getEscrowSellWalletId())
                .toWalletId(sellerWallet.getId())
                .amount(escrow.getSellerAmount())
                .description("Escrow refund: Trade #" + escrow.getTradeId())
                .tradeId(escrow.getTradeId())
                .build());
    }

    private void splitFunds(Escrow escrow) {
        // 50/50 split: half to each party
        BigDecimal halfSeller = escrow.getSellerAmount().divide(BigDecimal.TWO, 8, java.math.RoundingMode.HALF_UP);

        WalletResponse sellerSellWallet = walletServiceClient.getOrCreateWallet(escrow.getSellerId(), escrow.getSellCurrency().name());
        WalletResponse buyerSellWallet = walletServiceClient.getOrCreateWallet(escrow.getBuyerId(), escrow.getSellCurrency().name());

        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(escrow.getEscrowSellWalletId()).toWalletId(sellerSellWallet.getId())
                .amount(halfSeller).description("Escrow split: seller portion").tradeId(escrow.getTradeId()).build());
        kafkaTemplate.send("transfer-commands", ExecuteTransferCommand.builder()
                .fromWalletId(escrow.getEscrowSellWalletId()).toWalletId(buyerSellWallet.getId())
                .amount(halfSeller).description("Escrow split: buyer portion").tradeId(escrow.getTradeId()).build());
    }

    private EscrowResponse toResponse(Escrow e) {
        return EscrowResponse.builder()
                .id(e.getId()).tradeId(e.getTradeId())
                .sellerId(e.getSellerId()).buyerId(e.getBuyerId())
                .sellerAmount(e.getSellerAmount()).buyerAmount(e.getBuyerAmount())
                .sellCurrency(e.getSellCurrency().name()).buyCurrency(e.getBuyCurrency().name())
                .paymentDetails(e.getPaymentDetails())
                .state(e.getState()).disputeReason(e.getDisputeReason())
                .resolution(e.getResolution()).resolutionAction(e.getResolutionAction())
                .expiresAt(e.getExpiresAt()).createdAt(e.getCreatedAt())
                .build();
    }
}
