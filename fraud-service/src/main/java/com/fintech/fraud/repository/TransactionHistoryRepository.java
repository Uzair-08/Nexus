package com.fintech.fraud.repository;

import com.fintech.fraud.entity.TransactionHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.math.BigDecimal;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

@Repository
public interface TransactionHistoryRepository extends JpaRepository<TransactionHistory, Long> {
    List<TransactionHistory> findByUserIdAndTimestampAfter(Integer userId, LocalDateTime timestamp);

    TransactionHistory findFirstByUserIdAndTimestampAfterOrderByTimestampAsc(Integer userId, LocalDateTime timestamp);

    @Query("SELECT COUNT(t) FROM TransactionHistory t WHERE t.userId = :userId AND t.timestamp > :since AND t.amountUsd BETWEEN :minAmount AND :maxAmount")
    long countStructuringTransactions(@Param("userId") Integer userId, @Param("since") LocalDateTime since, @Param("minAmount") BigDecimal minAmount, @Param("maxAmount") BigDecimal maxAmount);

    @Query("SELECT t.amountUsd FROM TransactionHistory t WHERE t.userId = :userId ORDER BY t.timestamp DESC")
    List<BigDecimal> findRecentAmountUsdByUserId(@Param("userId") Integer userId, org.springframework.data.domain.Pageable pageable);
}

