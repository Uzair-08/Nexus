package com.fintech.wallet.entity;

import com.fintech.wallet.enums.ScheduleType;
import com.fintech.wallet.enums.ScheduledTransferStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "scheduled_transfers", indexes = {
        @Index(name = "idx_scheduled_next_run", columnList = "nextRunAt, status"),
        @Index(name = "idx_scheduled_sender", columnList = "senderWalletId")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ScheduledTransfer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private Integer senderWalletId;

    @Column(nullable = false)
    private Integer receiverWalletId;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal amount;

    @Column(nullable = false)
    private String currency;

    @Column(length = 255)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ScheduleType scheduleType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ScheduledTransferStatus status;

    @Column(nullable = false)
    private LocalDateTime nextRunAt;

    private LocalDateTime lastRunAt;

    private LocalDateTime endDate;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    @Builder.Default
    private int failureCount = 0;
}
