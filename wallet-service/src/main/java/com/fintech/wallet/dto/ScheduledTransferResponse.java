package com.fintech.wallet.dto;

import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ScheduledTransferResponse {
    private UUID id;
    private Integer senderWalletId;
    private Integer receiverWalletId;
    private BigDecimal amount;
    private String currency;
    private String note;
    private ScheduleType scheduleType;
    private ScheduledTransferStatus status;
    private LocalDateTime nextRunAt;
    private LocalDateTime lastRunAt;
    private LocalDateTime endDate;
    private LocalDateTime createdAt;
    private int failureCount;
}
