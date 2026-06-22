package com.fintech.fraud.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "transaction_history", indexes = {
    @Index(name = "idx_txn_userid_timestamp", columnList = "userId, timestamp"),
    @Index(name = "idx_txn_userid_amount", columnList = "userId, amountUsd")
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TransactionHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Integer userId;

    @Column(nullable = false)
    private String eventType;

    @Column(nullable = false)
    private BigDecimal amountUsd;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime timestamp;
}
