package com.fintech.fraud.repository;

import com.fintech.fraud.entity.UserRiskProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRiskProfileRepository extends JpaRepository<UserRiskProfile, Integer> {
    Optional<UserRiskProfile> findByUserId(Integer userId);
}
