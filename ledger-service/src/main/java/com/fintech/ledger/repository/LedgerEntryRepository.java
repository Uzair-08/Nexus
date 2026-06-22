package com.fintech.ledger.repository;

import com.fintech.ledger.entity.LedgerEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Integer> {
    Page<LedgerEntry> findByWalletIdOrderByCreatedAtDesc(Integer walletId, Pageable pageable);

    @Query("SELECT l.walletId as walletId, SUM(CASE WHEN l.entryType = 'CREDIT' THEN l.amount ELSE -l.amount END) as netAmount " +
           "FROM LedgerEntry l GROUP BY l.walletId")
    List<Object[]> getComputedBalances();

    List<LedgerEntry> findByReferenceIdAndWalletId(String referenceId, Integer walletId);

    List<LedgerEntry> findByWalletIdInOrderByCreatedAtAsc(List<Integer> walletIds);

    /**
     * Computes the running balance for a wallet by summing all credits and subtracting
     * all debits across the entire ledger history. This is the source of truth for
     * balanceAfter calculation and correctly handles pre-existing rows with balanceAfter=0.
     */
    @Query("SELECT COALESCE(SUM(CASE WHEN l.entryType = com.fintech.ledger.enums.EntryType.CREDIT THEN l.amount ELSE -l.amount END), 0) " +
           "FROM LedgerEntry l WHERE l.walletId = :walletId")
    BigDecimal computeRunningBalance(@Param("walletId") Integer walletId);
}
