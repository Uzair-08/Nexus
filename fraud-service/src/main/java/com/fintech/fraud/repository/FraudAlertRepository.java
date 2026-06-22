package com.fintech.fraud.repository;

import com.fintech.fraud.entity.FraudAlert;
import com.fintech.fraud.enums.AlertStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FraudAlertRepository extends JpaRepository<FraudAlert, Long> {
    List<FraudAlert> findByUserId(Integer userId);
    List<FraudAlert> findByStatus(AlertStatus status);
}
