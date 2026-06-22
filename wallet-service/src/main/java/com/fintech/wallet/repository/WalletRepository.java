package com.fintech.wallet.repository;

import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.entity.Wallet;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface WalletRepository extends JpaRepository<Wallet, Integer> {

    List<Wallet> findByUserId(Integer userId);

    Optional<Wallet> findByUserIdAndCurrency(Integer userId, Currency currency);

    Optional<Wallet> findByCurrencyAndSystemWalletTrue(Currency currency);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT w FROM Wallet w WHERE w.id = :id")
    Optional<Wallet> findByIdWithLock(@Param("id") Integer id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT w FROM Wallet w WHERE w.userId = :userId AND w.currency = :currency")
    Optional<Wallet> findByUserIdAndCurrencyWithLock(@Param("userId") Integer userId, @Param("currency") Currency currency);
}
