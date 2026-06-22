package com.fintech.wallet.service.impl;

import com.fintech.wallet.dto.CreateScheduledTransferRequest;
import com.fintech.wallet.dto.EntityMapper;
import com.fintech.wallet.dto.ScheduledTransferResponse;
import com.fintech.wallet.entity.ScheduledTransfer;
import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import com.fintech.wallet.exception.ResourceNotFoundException;
import com.fintech.wallet.repository.ScheduledTransferRepository;
import com.fintech.wallet.repository.WalletRepository;
import com.fintech.wallet.service.ScheduledTransferService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ScheduledTransferServiceImpl implements ScheduledTransferService {

    private final ScheduledTransferRepository scheduledTransferRepository;
    private final WalletRepository walletRepository;
    private final EntityMapper entityMapper;
    private final com.fintech.wallet.service.WalletService walletService;

    @Override
    @Transactional
    public ScheduledTransferResponse createScheduledTransfer(Integer senderWalletId, CreateScheduledTransferRequest req) {
        if (!walletRepository.existsById(senderWalletId)) {
            throw new ResourceNotFoundException("Sender wallet not found");
        }
        
        com.fintech.wallet.entity.Wallet receiverWallet = walletService.getOrCreateWallet(req.getReceiverUserId(), com.fintech.wallet.enums.Currency.valueOf(req.getCurrency()));

        if (senderWalletId.equals(receiverWallet.getId())) {
            throw new IllegalArgumentException("Cannot transfer to the same wallet");
        }
        if (req.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Amount must be greater than zero");
        }

        ScheduledTransfer transfer = ScheduledTransfer.builder()
                .senderWalletId(senderWalletId)
                .receiverWalletId(receiverWallet.getId())
                .amount(req.getAmount())
                .currency(req.getCurrency())
                .note(req.getNote())
                .scheduleType(ScheduleType.valueOf(req.getScheduleType().toUpperCase()))
                .status(ScheduledTransferStatus.ACTIVE)
                .nextRunAt(req.getStartAt())
                .endDate(req.getEndDate())
                .build();

        return entityMapper.toScheduledTransferResponse(scheduledTransferRepository.save(transfer));
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScheduledTransferResponse> getScheduledTransfersByWallet(Integer senderWalletId) {
        return scheduledTransferRepository.findBySenderWalletIdOrderByCreatedAtDesc(senderWalletId)
                .stream()
                .map(entityMapper::toScheduledTransferResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public ScheduledTransferResponse cancelScheduledTransfer(UUID transferId, Integer requestingWalletId) {
        ScheduledTransfer transfer = getAndValidateOwnership(transferId, requestingWalletId);
        transfer.setStatus(ScheduledTransferStatus.CANCELLED);
        return entityMapper.toScheduledTransferResponse(scheduledTransferRepository.save(transfer));
    }

    @Override
    @Transactional
    public ScheduledTransferResponse pauseScheduledTransfer(UUID transferId, Integer requestingWalletId) {
        ScheduledTransfer transfer = getAndValidateOwnership(transferId, requestingWalletId);
        transfer.setStatus(ScheduledTransferStatus.PAUSED);
        return entityMapper.toScheduledTransferResponse(scheduledTransferRepository.save(transfer));
    }

    @Override
    @Transactional
    public ScheduledTransferResponse resumeScheduledTransfer(UUID transferId, Integer requestingWalletId) {
        ScheduledTransfer transfer = getAndValidateOwnership(transferId, requestingWalletId);
        transfer.setStatus(ScheduledTransferStatus.ACTIVE);
        return entityMapper.toScheduledTransferResponse(scheduledTransferRepository.save(transfer));
    }

    private ScheduledTransfer getAndValidateOwnership(UUID transferId, Integer requestingWalletId) {
        ScheduledTransfer transfer = scheduledTransferRepository.findById(transferId)
                .orElseThrow(() -> new ResourceNotFoundException("Scheduled transfer not found"));
        if (!transfer.getSenderWalletId().equals(requestingWalletId)) {
            throw new AccessDeniedException("You do not own this scheduled transfer");
        }
        return transfer;
    }
}
