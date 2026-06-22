package com.fintech.auth.config;

import com.fintech.auth.constants.AuthConstants;
import com.fintech.auth.service.JwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Locale;

@Component
@Slf4j
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;
    private final MessageSource messageSource;
    private final StringRedisTemplate redisTemplate;

    public JwtAuthenticationFilter(JwtService jwtService,
                                   @Lazy UserDetailsService userDetailsService,
                                   MessageSource messageSource,
                                   StringRedisTemplate redisTemplate) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.messageSource = messageSource;
        this.redisTemplate = redisTemplate;
    }

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        final String authHeader = request.getHeader(AuthConstants.AUTH_HEADER);
        if (authHeader == null || !authHeader.startsWith(AuthConstants.BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        final String jwt = authHeader.substring(AuthConstants.BEARER_PREFIX.length());

        if (jwt.isBlank()) {
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.missing"));
            return;
        }

        try {
            final String jti = jwtService.extractId(jwt);
            if (jti != null && Boolean.TRUE.equals(redisTemplate.hasKey("jwt:blacklist:" + jti))) {
                log.warn("JWT AUTH FAILED | reason=BLACKLISTED_TOKEN | uri={}", request.getRequestURI());
                sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, "Token has been revoked");
                return;
            }

            final String userEmail = jwtService.extractUsername(jwt);
            if (userEmail != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                UserDetails userDetails = userDetailsService.loadUserByUsername(userEmail);
                if (jwtService.isTokenValid(jwt, userDetails)) {
                    var authToken = new UsernamePasswordAuthenticationToken(
                            userDetails, null, userDetails.getAuthorities());
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                    log.debug("JWT AUTH OK | email={} | uri={}", userEmail, request.getRequestURI());
                } else {
                    sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.invalid"));
                    return;
                }
            }
        } catch (io.jsonwebtoken.ExpiredJwtException ex) {
            log.warn("JWT AUTH FAILED | reason=TOKEN_EXPIRED | uri={}", request.getRequestURI());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.expired"));
            return;
        } catch (io.jsonwebtoken.MalformedJwtException ex) {
            log.warn("JWT AUTH FAILED | reason=MALFORMED_TOKEN | uri={}", request.getRequestURI());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.malformed"));
            return;
        } catch (io.jsonwebtoken.security.SignatureException ex) {
            log.warn("JWT AUTH FAILED | reason=INVALID_SIGNATURE | uri={}", request.getRequestURI());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.signature.invalid"));
            return;
        } catch (io.jsonwebtoken.UnsupportedJwtException ex) {
            log.warn("JWT AUTH FAILED | reason=UNSUPPORTED_TOKEN | uri={}", request.getRequestURI());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.token.unsupported"));
            return;
        } catch (UsernameNotFoundException ex) {
            log.warn("JWT AUTH FAILED | reason=USER_DELETED | uri={}", request.getRequestURI());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.user.deleted"));
            return;
        } catch (Exception ex) {
            log.warn("JWT AUTH FAILED | reason=UNKNOWN | uri={} | error={}", request.getRequestURI(), ex.getMessage());
            sendErrorResponse(response, HttpServletResponse.SC_UNAUTHORIZED, msg("error.jwt.auth.failed"));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void sendErrorResponse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        String body = String.format(
                "{\"timestamp\":\"%s\",\"status\":%d,\"error\":\"Unauthorized\",\"message\":\"%s\"}",
                LocalDateTime.now(), status, message);
        response.getWriter().write(body);
    }

    private String msg(String key, Object... args) {
        return messageSource.getMessage(key, args, Locale.getDefault());
    }
}
