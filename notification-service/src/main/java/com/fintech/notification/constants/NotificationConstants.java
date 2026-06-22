package com.fintech.notification.constants;

import java.math.BigDecimal;

public final class NotificationConstants {

    private NotificationConstants() {
    }

    public static final String BEARER_PREFIX = "Bearer ";
    public static final String AUTH_HEADER = "Authorization";
    public static final String CLAIM_USER_ID = "userId";
    public static final String CLAIM_ROLE = "role";

    public static final BigDecimal SYSTEM_INITIAL_BALANCE = BigDecimal.ZERO;
    // All commission routes to the SYSTEM account (user id=1)
    public static final int SYSTEM_USER_ID = 1;
}

