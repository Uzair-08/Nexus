package com.fintech.wallet.service.impl;

import com.fintech.wallet.dto.CreateWalletRequest;
import com.fintech.wallet.enums.Currency;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.client.LedgerServiceClient;
import com.fintech.wallet.repository.WalletRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WalletServiceImplTest {

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private LedgerServiceClient ledgerServiceClient;

    @InjectMocks
    private WalletServiceImpl walletService;

    @Test
    @DisplayName("createWallet - success - creates wallet with zero balance")
    void createWallet_success() {
        CreateWalletRequest req = new CreateWalletRequest();
        req.setCurrency(Currency.USD);

        when(walletRepository.findByUserIdAndCurrency(1, Currency.USD)).thenReturn(Optional.empty());
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> {
            Wallet w = inv.getArgument(0);
            w.setId(10);
            return w;
        });

        Wallet result = walletService.createWallet(1, req);

        assertNotNull(result);
        assertEquals(10, result.getId());
        assertEquals(1, result.getUserId());
        assertEquals(Currency.USD, result.getCurrency());
        assertEquals(BigDecimal.ZERO, result.getAvailableBalance());
    }

    @Test
    @DisplayName("createWallet - duplicate - throws IllegalArgumentException")
    void createWallet_duplicate_throws() {
        CreateWalletRequest req = new CreateWalletRequest();
        req.setCurrency(Currency.USD);

        Wallet existing = Wallet.builder().id(5).userId(1).currency(Currency.USD).build();
        when(walletRepository.findByUserIdAndCurrency(1, Currency.USD)).thenReturn(Optional.of(existing));

        assertThrows(IllegalArgumentException.class, () -> walletService.createWallet(1, req));
        verify(walletRepository, never()).save(any());
    }

    @Test
    @DisplayName("deposit - wrong owner - throws IllegalArgumentException")
    void deposit_wrongOwner_throws() {
        Wallet wallet = Wallet.builder().id(1).userId(99).currency(Currency.USD).build();
        when(walletRepository.findById(1)).thenReturn(Optional.of(wallet));

        com.fintech.wallet.dto.DepositRequest req = new com.fintech.wallet.dto.DepositRequest();
        req.setAmount(new BigDecimal("100"));
        req.setPaymentMethod("CARD");
        assertThrows(IllegalArgumentException.class, () -> walletService.deposit(1, 1, req));
    }
}
