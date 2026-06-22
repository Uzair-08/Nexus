package com.fintech.auth.repository;

import com.fintech.auth.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSession, String> {
    List<UserSession> findTop5ByUserIdOrderByLastActiveAtDesc(Integer userId);
    
    @Modifying
    @Query("UPDATE UserSession s SET s.revoked = true WHERE s.userId = :userId AND s.sessionId != :currentSessionId")
    void revokeAllOtherSessions(Integer userId, String currentSessionId);
}
