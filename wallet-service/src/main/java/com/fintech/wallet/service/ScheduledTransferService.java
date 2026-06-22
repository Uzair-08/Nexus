package com.fintech.wallet.service;

import com.fintech.wallet.dto.CreateScheduledTransferRequest;
import com.fintech.wallet.dto.ScheduledTransferResponse;

import java.util.List;
import java.util.UUID;

public interface ScheduledTransferService {

    ScheduledTransferResponse createScheduledTransfer(Integer senderWalletId, CreateScheduledTransferRequest request);

    List<ScheduledTransferResponse> getScheduledTransfersByWallet(Integer senderWalletId);

    ScheduledTransferResponse cancelScheduledTransfer(UUID transferId, Integer requestingWalletId);

    ScheduledTransferResponse pauseScheduledTransfer(UUID transferId, Integer requestingWalletId);

    ScheduledTransferResponse resumeScheduledTransfer(UUID transferId, Integer requestingWalletId);
}
