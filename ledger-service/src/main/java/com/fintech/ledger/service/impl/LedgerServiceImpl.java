package com.fintech.ledger.service.impl;

import com.fintech.ledger.dto.EntityMapper;
import com.fintech.ledger.dto.LedgerEntryResponse;
import com.fintech.ledger.dto.TransferRequest;
import com.fintech.ledger.enums.EntryType;
import com.fintech.ledger.entity.LedgerEntry;
import com.fintech.ledger.repository.LedgerEntryRepository;
import com.fintech.ledger.service.LedgerService;
import com.fintech.ledger.event.LedgerEntryCreatedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class LedgerServiceImpl implements LedgerService {

    private final LedgerEntryRepository ledgerEntryRepository;
    private final EntityMapper entityMapper;
    private final MessageSource messageSource;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Override
    @Transactional
    public String transfer(TransferRequest request) {
        Integer fromId = request.getFromWalletId();
        Integer toId = request.getToWalletId();
        BigDecimal amount = request.getAmount();

        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                    messageSource.getMessage("error.transfer.amount.invalid", new Object[]{amount}, Locale.getDefault()));
        }

        log.debug("TRANSFER BEGIN | from={} | to={} | amount={} | tradeId={}", fromId, toId, amount, request.getTradeId());

        String refId = UUID.randomUUID().toString();

        // Compute running balance BEFORE this entry, then subtract for DEBIT
        BigDecimal fromBalanceBefore = ledgerEntryRepository.computeRunningBalance(fromId);
        BigDecimal fromBalanceAfter = fromBalanceBefore.subtract(amount);

        LedgerEntry debitEntry = ledgerEntryRepository.save(LedgerEntry.builder()
                .walletId(fromId).tradeId(request.getTradeId())
                .entryType(EntryType.DEBIT).amount(amount)
                .balanceAfter(fromBalanceAfter)
                .referenceId(refId).description(request.getDescription()).build());

        kafkaTemplate.send("ledger-events", LedgerEntryCreatedEvent.builder()
                .referenceId(refId).walletId(fromId).tradeId(request.getTradeId())
                .entryType("DEBIT").amount(amount).createdAt(debitEntry.getCreatedAt()).build());

        if (toId != null) {
            // Compute running balance BEFORE this entry, then add for CREDIT
            BigDecimal toBalanceBefore = ledgerEntryRepository.computeRunningBalance(toId);
            BigDecimal toBalanceAfter = toBalanceBefore.add(amount);

            LedgerEntry creditEntry = ledgerEntryRepository.save(LedgerEntry.builder()
                    .walletId(toId).tradeId(request.getTradeId())
                    .entryType(EntryType.CREDIT).amount(amount)
                    .balanceAfter(toBalanceAfter)
                    .referenceId(refId).description(request.getDescription()).build());

            kafkaTemplate.send("ledger-events", LedgerEntryCreatedEvent.builder()
                    .referenceId(refId).walletId(toId).tradeId(request.getTradeId())
                    .entryType("CREDIT").amount(amount).createdAt(creditEntry.getCreatedAt()).build());
        }

        log.info("TRANSFER OK | ref={} | from={} | to={} | amount={} | tradeId={}",
                refId, fromId, toId, amount, request.getTradeId());
        return refId;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<LedgerEntryResponse> getWalletLedger(Integer walletId, Pageable pageable) {
        return ledgerEntryRepository.findByWalletIdOrderByCreatedAtDesc(walletId, pageable)
                .map(entityMapper::toLedgerEntryResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<LedgerEntryResponse> getGlobalAudit(Pageable pageable) {
        return ledgerEntryRepository.findAll(pageable)
                .map(entityMapper::toLedgerEntryResponse);
    }
}
