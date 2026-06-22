package com.fintech.ai.repository;

import com.fintech.ai.entity.ConditionalOrder;
import com.fintech.ai.enums.OrderStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface ConditionalOrderRepository extends JpaRepository<ConditionalOrder, Integer> {

    List<ConditionalOrder> findByUserIdOrderByCreatedAtDesc(Integer userId);

    List<ConditionalOrder> findByStatus(OrderStatus status);

    List<ConditionalOrder> findByStatusAndExpiresAtBefore(OrderStatus status, LocalDateTime now);
}
