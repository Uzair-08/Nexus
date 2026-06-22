package com.fintech.ledger.service.impl;

import com.fintech.ledger.dto.TransferRequest;
import com.fintech.ledger.enums.EntryType;
import com.fintech.ledger.entity.LedgerEntry;
import com.fintech.ledger.repository.LedgerEntryRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LedgerServiceImplTest {

    @Mock
    private LedgerEntryRepository ledgerEntryRepository;

    @Mock
    private org.springframework.context.MessageSource messageSource;

    @Mock
    private org.springframework.kafka.core.KafkaTemplate<String, Object> kafkaTemplate;

    @InjectMocks
    private LedgerServiceImpl ledgerService;

    @Test
    @DisplayName("transfer - success - creates debit and credit entries")
    void transfer_success() {
        when(ledgerEntryRepository.save(any(LedgerEntry.class))).thenAnswer(inv -> inv.getArgument(0));

        TransferRequest req = new TransferRequest();
        req.setFromWalletId(1);
        req.setToWalletId(2);
        req.setAmount(new BigDecimal("1000.0000"));
        req.setDescription("Test transfer");

        String refId = ledgerService.transfer(req);

        assertNotNull(refId);

        ArgumentCaptor<LedgerEntry> entryCaptor = ArgumentCaptor.forClass(LedgerEntry.class);
        verify(ledgerEntryRepository, times(2)).save(entryCaptor.capture());

        var entries = entryCaptor.getAllValues();
        assertEquals(EntryType.DEBIT, entries.get(0).getEntryType());
        assertEquals(EntryType.CREDIT, entries.get(1).getEntryType());
        assertEquals(entries.get(0).getReferenceId(), entries.get(1).getReferenceId());
        
        verify(kafkaTemplate, times(2)).send(anyString(), any(com.fintech.ledger.event.LedgerEntryCreatedEvent.class));
    }

    @Test
    @DisplayName("transfer - negative amount - throws IllegalArgumentException")
    void transfer_negativeAmount_throws() {
        when(messageSource.getMessage(anyString(), any(), any())).thenReturn("Invalid amount");
        TransferRequest req = new TransferRequest();
        req.setFromWalletId(1);
        req.setToWalletId(2);
        req.setAmount(new BigDecimal("-100"));

        assertThrows(IllegalArgumentException.class, () -> ledgerService.transfer(req));
    }
}
