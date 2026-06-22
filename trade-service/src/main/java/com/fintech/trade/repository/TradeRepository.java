package com.fintech.trade.repository;

import com.fintech.trade.entity.Trade;
import com.fintech.trade.enums.TradeState;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import com.fintech.trade.enums.Currency;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface TradeRepository extends JpaRepository<Trade, Integer> {

    @Query("SELECT t FROM Trade t WHERE t.state IN ('OPEN', 'PARTIALLY_FILLED') " +
           "AND (:sellCurrency IS NULL OR t.sellCurrency = :sellCurrency) " +
           "AND (:buyCurrency IS NULL OR t.buyCurrency = :buyCurrency) " +
           "AND (:type IS NULL OR t.type = :type)")
    Page<Trade> findActiveMarketTradesFiltered(@Param("sellCurrency") Currency sellCurrency, 
                                               @Param("buyCurrency") Currency buyCurrency, 
                                               @Param("type") com.fintech.trade.enums.TradeType type,
                                               Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Trade t WHERE t.id = :id")
    Optional<Trade> findByIdWithLock(@Param("id") Integer id);

    Page<Trade> findByState(TradeState state, Pageable pageable);

    List<Trade> findByStateIn(List<TradeState> states);

    List<Trade> findByStateAndExpiresAtBefore(TradeState state, LocalDateTime date);

    @Query("SELECT t FROM Trade t WHERE (t.sellerId = :userId OR t.buyerId = :userId) " +
           "ORDER BY CASE WHEN t.state = 'OPEN' THEN 1 WHEN t.state = 'PARTIALLY_FILLED' THEN 2 ELSE 3 END, t.createdAt DESC")
    Page<Trade> findUserTradesCustomOrdered(@Param("userId") Integer userId, Pageable pageable);

    @Query("SELECT COUNT(t) FROM Trade t WHERE t.sellerId = :userId AND t.state IN ('OPEN', 'PARTIALLY_FILLED')")
    long countActiveTradesByUserId(@Param("userId") Integer userId);

    @Query("SELECT COUNT(t) FROM Trade t WHERE (t.sellerId = :userId OR t.buyerId = :userId) AND t.state = 'ESCROWED'")
    long countEscrowedTradesByUserId(@Param("userId") Integer userId);

    @Query("SELECT t FROM Trade t WHERE (t.sellerId = :userId OR t.buyerId = :userId) AND t.state IN ('COMPLETED', 'SETTLED') AND t.createdAt >= :since")
    List<Trade> findSettledTradesByUserIdSince(@Param("userId") Integer userId, @Param("since") LocalDateTime since);
}
