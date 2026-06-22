package com.fintech.trade.repository;

import com.fintech.trade.entity.Escrow;
import com.fintech.trade.enums.EscrowState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface EscrowRepository extends JpaRepository<Escrow, Integer> {

    Optional<Escrow> findByTradeId(Integer tradeId);

    List<Escrow> findByState(EscrowState state);

    List<Escrow> findByStateAndExpiresAtBefore(EscrowState state, LocalDateTime now);

    List<Escrow> findBySellerIdOrBuyerIdOrderByCreatedAtDesc(Integer sellerId, Integer buyerId);
}
