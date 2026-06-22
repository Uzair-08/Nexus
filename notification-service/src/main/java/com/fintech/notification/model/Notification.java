package com.fintech.notification.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "notifications")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    private String type; // e.g., DEPOSIT, WITHDRAWAL, TRADE_FILL
    private String title;
    private String message;
    private Integer userId;
    private boolean read;
    private LocalDateTime createdAt;
}
