package com.fintech.auth.repository;

import com.fintech.auth.entity.LoginHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface LoginHistoryRepository extends JpaRepository<LoginHistory, Integer> {
    List<LoginHistory> findTop5ByUserIdOrderByTimestampDesc(Integer userId);
}
