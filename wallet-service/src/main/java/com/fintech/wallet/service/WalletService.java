package com.fintech.wallet.service;

import com.fintech.wallet.dto.CreateWalletRequest;
import com.fintech.wallet.dto.DepositRequest;
import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.entity.Wallet;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public interface WalletService {

    Wallet createWallet(Integer userId, CreateWalletRequest request);

    List<Wallet> getUserWallets(Integer userId);

    List<Wallet> getAllWallets();

    Wallet getWallet(Integer walletId);

    Wallet deposit(Integer userId, Integer walletId, DepositRequest request);

    Wallet withdraw(Integer userId, Integer walletId, BigDecimal amount);

    Wallet transferDirect(Integer userId, Integer fromWalletId, Integer destinationUserId, BigDecimal amount);

    Wallet findSystemWallet(Currency currency);

    Wallet getOrCreateWallet(Integer userId, Currency currency);

    
    Wallet toggleFreeze(Integer walletId);

    
    Map<Currency, BigDecimal> getLiquidityMetrics();

    
    Map<Currency, BigDecimal> getRevenueMetrics();
}

