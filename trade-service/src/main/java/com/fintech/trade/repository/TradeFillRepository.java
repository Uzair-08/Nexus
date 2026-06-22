package com.fintech.trade.repository;

import com.fintech.trade.entity.TradeFill;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TradeFillRepository extends JpaRepository<TradeFill, Integer> {

    List<TradeFill> findByTradeIdOrderByCreatedAtAsc(Integer tradeId);

    long countByTradeId(Integer tradeId);
}
