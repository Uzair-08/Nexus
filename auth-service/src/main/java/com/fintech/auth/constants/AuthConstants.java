package com.fintech.auth.constants;

public final class AuthConstants {

    private AuthConstants() {
    }

    public static final String SYSTEM_EMAIL = "system@fintech.internal";
    public static final String SYSTEM_FULL_NAME = "SYSTEM";
    public static final String SYSTEM_PASSWORD = "SYSTEM_INTERNAL_NO_LOGIN";

    public static final String CLAIM_USER_ID = "userId";
    public static final String CLAIM_ROLE = "role";

    public static final String BEARER_PREFIX = "Bearer ";
    public static final String AUTH_HEADER = "Authorization";
}
