package com.fintech.auth.repository;

import com.fintech.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Integer> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);
    
    Optional<User> findByIdOrEmail(Integer id, String email);

    Optional<User> findFirstByFullNameContainingIgnoreCase(String fullName);

    java.util.List<User> findByKycStatus(com.fintech.auth.enums.KycStatus status);
}
