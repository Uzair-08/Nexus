package com.fintech.wallet.repository;

import com.fintech.wallet.entity.ScheduledTransfer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Repository
public interface ScheduledTransferRepository extends JpaRepository<ScheduledTransfer, UUID> {

    @Query("SELECT s FROM ScheduledTransfer s WHERE s.status = 'ACTIVE' AND s.nextRunAt <= :now")
    List<ScheduledTransfer> findDueTransfers(@Param("now") LocalDateTime now);

    List<ScheduledTransfer> findBySenderWalletIdOrderByCreatedAtDesc(Integer senderWalletId);
}
