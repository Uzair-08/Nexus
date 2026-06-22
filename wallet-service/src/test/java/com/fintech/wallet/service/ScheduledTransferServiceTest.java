package com.fintech.wallet.service;

import com.fintech.wallet.dto.CreateScheduledTransferRequest;
import com.fintech.wallet.dto.EntityMapper;
import com.fintech.wallet.dto.ScheduledTransferResponse;
import com.fintech.wallet.entity.ScheduledTransfer;
import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import com.fintech.wallet.repository.ScheduledTransferRepository;
import com.fintech.wallet.repository.WalletRepository;
import com.fintech.wallet.service.impl.ScheduledTransferServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class ScheduledTransferServiceTest {

    @Mock
    private ScheduledTransferRepository repository;

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private EntityMapper entityMapper;

    @Mock
    private com.fintech.wallet.service.WalletService walletService;

    @InjectMocks
    private ScheduledTransferServiceImpl service;

    private UUID transferId;
    private ScheduledTransfer scheduledTransfer;

    @BeforeEach
    void setUp() {
        transferId = UUID.randomUUID();
        scheduledTransfer = ScheduledTransfer.builder()
                .id(transferId)
                .senderWalletId(1)
                .receiverWalletId(2)
                .amount(new BigDecimal("100.00"))
                .currency("USD")
                .scheduleType(ScheduleType.DAILY)
                .status(ScheduledTransferStatus.ACTIVE)
                .nextRunAt(LocalDateTime.now())
                .build();
    }

    @Test
    void testCreateScheduledTransfer_ValidData() {
        CreateScheduledTransferRequest req = new CreateScheduledTransferRequest();
        req.setReceiverUserId(2);
        req.setAmount(new BigDecimal("100.00"));
        req.setCurrency("USD");
        req.setScheduleType("DAILY");
        req.setStartAt(LocalDateTime.now());

        when(walletRepository.existsById(1)).thenReturn(true);
        
        com.fintech.wallet.entity.Wallet receiverWallet = com.fintech.wallet.entity.Wallet.builder().id(2).userId(2).currency(com.fintech.wallet.enums.Currency.USD).build();
        when(walletService.getOrCreateWallet(eq(2), any())).thenReturn(receiverWallet);
        when(repository.save(any(ScheduledTransfer.class))).thenReturn(scheduledTransfer);

        ScheduledTransferResponse mockResponse = new ScheduledTransferResponse();
        mockResponse.setStatus(ScheduledTransferStatus.ACTIVE);
        when(entityMapper.toScheduledTransferResponse(any(ScheduledTransfer.class))).thenReturn(mockResponse);

        ScheduledTransferResponse res = service.createScheduledTransfer(1, req);

        assertNotNull(res);
        assertEquals(ScheduledTransferStatus.ACTIVE, res.getStatus());
        verify(repository, times(1)).save(any(ScheduledTransfer.class));
    }

    @Test
    void testCreateScheduledTransfer_SameSenderReceiver_ThrowsException() {
        CreateScheduledTransferRequest req = new CreateScheduledTransferRequest();
        req.setReceiverUserId(1);
        req.setAmount(new BigDecimal("100.00"));

        when(walletRepository.existsById(1)).thenReturn(true);
        com.fintech.wallet.entity.Wallet receiverWallet = com.fintech.wallet.entity.Wallet.builder().id(1).userId(1).build();
        when(walletService.getOrCreateWallet(eq(1), any())).thenReturn(receiverWallet);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () -> {
            service.createScheduledTransfer(1, req);
        });
        assertEquals("Cannot transfer to the same wallet", ex.getMessage());
    }

    @Test
    void testCancelScheduledTransfer_WrongOwner_ThrowsException() {
        when(repository.findById(transferId)).thenReturn(Optional.of(scheduledTransfer));

        // Attempting to cancel with walletId=999 (not owner)
        AccessDeniedException ex = assertThrows(AccessDeniedException.class, () -> {
            service.cancelScheduledTransfer(transferId, 999);
        });
        assertEquals("You do not own this scheduled transfer", ex.getMessage());
    }
}
