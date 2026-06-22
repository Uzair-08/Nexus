package com.fintech.trade.service;

import com.fintech.trade.dto.ArbitrateRequest;
import com.fintech.trade.dto.DisputeRequest;
import com.fintech.trade.dto.EscrowResponse;
import com.fintech.trade.entity.Escrow;
import com.fintech.trade.enums.Currency;

import java.math.BigDecimal;
import java.util.List;

public interface EscrowService {

    Escrow createEscrow(Integer tradeId, Integer sellerId, Integer buyerId, 
                        BigDecimal sellerAmount, BigDecimal buyerAmount, 
                        Currency sellCurrency, Currency buyCurrency, String paymentDetails);

    EscrowResponse getEscrow(Integer tradeId);

    EscrowResponse markAsPaid(Integer tradeId, Integer buyerId);

    EscrowResponse confirmEscrow(Integer tradeId, Integer userId);

    EscrowResponse disputeEscrow(Integer tradeId, Integer userId, DisputeRequest request);

    EscrowResponse arbitrate(Integer escrowId, Integer adminId, ArbitrateRequest request);

    List<EscrowResponse> getDisputes();

    List<EscrowResponse> getUserEscrows(Integer userId);
}
