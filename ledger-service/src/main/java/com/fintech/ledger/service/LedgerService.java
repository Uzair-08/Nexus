package com.fintech.ledger.service;

import com.fintech.ledger.dto.LedgerEntryResponse;
import com.fintech.ledger.dto.TransferRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface LedgerService {

    String transfer(TransferRequest request);

    
    Page<LedgerEntryResponse> getWalletLedger(Integer walletId, Pageable pageable);

    
    Page<LedgerEntryResponse> getGlobalAudit(Pageable pageable);
}

