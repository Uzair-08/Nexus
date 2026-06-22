package com.fintech.wallet.scheduler;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.wallet.entity.ScheduledTransfer;
import com.fintech.wallet.entity.Wallet;
import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import com.fintech.wallet.repository.ScheduledTransferRepository;
import com.fintech.wallet.repository.WalletRepository;
import com.fintech.wallet.service.WalletService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class ScheduledTransferExecutorTest {

    @Mock
    private ScheduledTransferRepository repository;

    @Mock
    private WalletService walletService;

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    @Mock
    private ObjectMapper objectMapper;

    @InjectMocks
    private ScheduledTransferExecutor executor;

    @Test
    void testCalculateNextRunAt() {
        ScheduledTransfer transfer = new ScheduledTransfer();
        LocalDateTime baseDate = LocalDateTime.of(2023, 10, 1, 10, 0);
        transfer.setLastRunAt(baseDate);

        transfer.setScheduleType(ScheduleType.ONCE);
        LocalDateTime nextOnce = ReflectionTestUtils.invokeMethod(executor, "calculateNextRunAt", transfer);
        assertNull(nextOnce);

        transfer.setScheduleType(ScheduleType.DAILY);
        LocalDateTime nextDaily = ReflectionTestUtils.invokeMethod(executor, "calculateNextRunAt", transfer);
        assertEquals(baseDate.plusDays(1), nextDaily);

        transfer.setScheduleType(ScheduleType.WEEKLY);
        LocalDateTime nextWeekly = ReflectionTestUtils.invokeMethod(executor, "calculateNextRunAt", transfer);
        assertEquals(baseDate.plusWeeks(1), nextWeekly);

        transfer.setScheduleType(ScheduleType.MONTHLY);
        LocalDateTime nextMonthly = ReflectionTestUtils.invokeMethod(executor, "calculateNextRunAt", transfer);
        assertEquals(baseDate.plusMonths(1), nextMonthly);
    }

    @Test
    void testExecuteDueTransfers_Fails3Times_Cancels() {
        ScheduledTransfer transfer = new ScheduledTransfer();
        transfer.setId(UUID.randomUUID());
        transfer.setSenderWalletId(1);
        transfer.setReceiverWalletId(2);
        transfer.setAmount(new BigDecimal("100.00"));
        transfer.setFailureCount(2); // Will be 3 after this failure
        transfer.setStatus(ScheduledTransferStatus.ACTIVE);

        when(repository.findDueTransfers(any(LocalDateTime.class))).thenReturn(List.of(transfer));

        // Mock error finding wallet to simulate failure
        when(walletRepository.findById(1)).thenThrow(new RuntimeException("Simulated error"));

        executor.executeDueTransfers();

        assertEquals(3, transfer.getFailureCount());
        assertEquals(ScheduledTransferStatus.CANCELLED, transfer.getStatus());
        verify(repository, times(1)).save(transfer);
    }
}
