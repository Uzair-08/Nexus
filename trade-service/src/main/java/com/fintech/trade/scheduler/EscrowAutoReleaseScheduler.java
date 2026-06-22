package com.fintech.trade.scheduler;

import com.fintech.trade.entity.Escrow;
import com.fintech.trade.enums.EscrowState;
import com.fintech.trade.repository.EscrowRepository;
import com.fintech.trade.service.EscrowService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class EscrowAutoReleaseScheduler {

    private final EscrowRepository escrowRepository;
    private final EscrowService escrowService;

    @Scheduled(fixedRate = 300000) // Every 5 minutes
    public void autoReleaseExpiredEscrows() {
        List<Escrow> expired = escrowRepository.findByStateAndExpiresAtBefore(
                EscrowState.ESCROWED, LocalDateTime.now());

        for (Escrow escrow : expired) {
            try {
                log.info("ESCROW_AUTO_RELEASE | escrowId={} | tradeId={} | expired at {}",
                        escrow.getId(), escrow.getTradeId(), escrow.getExpiresAt());
                escrowService.confirmEscrow(escrow.getTradeId(), escrow.getBuyerId());
            } catch (Exception e) {
                log.error("ESCROW_AUTO_RELEASE FAILED | escrowId={} | error={}", escrow.getId(), e.getMessage());
            }
        }
    }
}
