package com.fintech.auth.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "login_history")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LoginHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "user_id", nullable = false)
    private Integer userId;

    @Column(name = "device")
    private String device;

    @Column(name = "ip_address")
    private String ipAddress;

    @Column(name = "status", nullable = false)
    private String status; // "Success" or "Failed"

    @Column(name = "timestamp", nullable = false)
    private LocalDateTime timestamp;
}
