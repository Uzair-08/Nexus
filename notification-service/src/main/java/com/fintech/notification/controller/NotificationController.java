package com.fintech.notification.controller;

import com.fintech.notification.model.Notification;
import com.fintech.notification.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notificationRepository;

    @GetMapping
    public ResponseEntity<Page<Notification>> getUserNotifications(
            @RequestHeader(value = "X-User-Id", required = false) Integer userIdHeader,
            @RequestParam(required = false) Integer userId,
            @PageableDefault(size = 20) Pageable pageable) {
        
        Integer targetUserId = userIdHeader != null ? userIdHeader : userId;
        if (targetUserId == null) {
            return ResponseEntity.badRequest().build();
        }

        return ResponseEntity.ok(notificationRepository.findByUserIdOrderByCreatedAtDesc(targetUserId, pageable));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Void> markAsRead(@PathVariable Integer id) {
        notificationRepository.findById(id).ifPresent(notification -> {
            notification.setRead(true);
            notificationRepository.save(notification);
        });
        return ResponseEntity.ok().build();
    }

    @PostMapping("/read-all")
    public ResponseEntity<Void> markAllAsRead(
            @RequestHeader(value = "X-User-Id", required = false) Integer userIdHeader,
            @RequestParam(required = false) Integer userId) {
        
        Integer targetUserId = userIdHeader != null ? userIdHeader : userId;
        if (targetUserId != null) {
            var unread = notificationRepository.findByUserIdAndReadFalse(targetUserId);
            unread.forEach(n -> n.setRead(true));
            notificationRepository.saveAll(unread);
        }
        return ResponseEntity.ok().build();
    }
    
    @GetMapping("/unread-count")
    public ResponseEntity<Long> getUnreadCount(
            @RequestHeader(value = "X-User-Id", required = false) Integer userIdHeader,
            @RequestParam(required = false) Integer userId) {
            
        Integer targetUserId = userIdHeader != null ? userIdHeader : userId;
        if (targetUserId == null) {
            return ResponseEntity.ok(0L);
        }
        return ResponseEntity.ok(notificationRepository.countByUserIdAndReadFalse(targetUserId));
    }
}
