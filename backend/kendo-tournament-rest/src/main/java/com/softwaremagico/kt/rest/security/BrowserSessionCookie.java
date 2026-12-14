package com.softwaremagico.kt.rest.security;

/*-
 * #%L
 * Kendo Tournament Manager (Rest)
 * %%
 * Copyright (C) 2021 - 2026 Softwaremagico
 * %%
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 * #L%
 */

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

/**
 * Builds and reads the cookies used by the browser authentication flow.
 * <p>
 * The access token lives in a host-only ({@code __Host-} prefixed), {@code HttpOnly},
 * {@code Secure}, {@code SameSite=Lax} cookie so JavaScript cannot read it. A second,
 * JavaScript-readable cookie carries a random CSRF token that the browser must echo in
 * the {@code X-XSRF-TOKEN} header for every state-changing request authenticated by the
 * session cookie (double-submit pattern).
 * </p>
 * <p>
 * Cookies are only issued when the caller explicitly opts into cookie mode; Bearer
 * clients keep receiving the legacy response header. This helper never downgrades the
 * cookie to an insecure one.
 * </p>
 */
public final class BrowserSessionCookie {
    public static final String NAME = "__Host-kendo-session";
    public static final String CSRF_COOKIE = "XSRF-TOKEN";
    public static final String CSRF_HEADER = "X-XSRF-TOKEN";
    public static final String AUTH_MODE_HEADER = "X-Kendo-Auth-Mode";
    public static final String AUTH_MODE_COOKIE = "cookie";

    private static final int CSRF_TOKEN_BYTES = 32;
    private static final SecureRandom RANDOM = new SecureRandom();
    private BrowserSessionCookie() {
    }

    public static ResponseCookie issue(String token, Duration lifetime) {
        validateToken(token);
        return sessionCookie(token).maxAge(validLifetime(lifetime)).build();
    }

    public static ResponseCookie clear() {
        return sessionCookie("").maxAge(Duration.ZERO).build();
    }

    public static ResponseCookie issueCsrf(String token, Duration lifetime) {
        validateToken(token);
        return csrfCookie(token).maxAge(validLifetime(lifetime)).build();
    }

    public static ResponseCookie clearCsrf() {
        return csrfCookie("").maxAge(Duration.ZERO).build();
    }

    public static String newCsrfToken() {
        final byte[] value = new byte[CSRF_TOKEN_BYTES];
        RANDOM.nextBytes(value);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }

    /**
     * Accepts cookie mode when the browser explicitly requests it or when an
     * authenticated request carries no Bearer header but does carry a session
     * cookie. A present Authorization header always wins so a forged header can
     * never force a fallback to the ambient cookie.
     */
    public static boolean isCookieMode(HttpServletRequest request) {
        if (request == null) {
            return false;
        }
        if (AUTH_MODE_COOKIE.equalsIgnoreCase(request.getHeader(AUTH_MODE_HEADER))) {
            return true;
        }
        return request.getHeader(HttpHeaders.AUTHORIZATION) == null && readSession(request) != null;
    }

    public static String readSession(HttpServletRequest request) {
        return readCookie(request, NAME);
    }

    public static String readCsrf(HttpServletRequest request) {
        return readCookie(request, CSRF_COOKIE);
    }

    public static boolean matches(String expected, String received) {
        if (expected == null || received == null) {
            return false;
        }
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                received.getBytes(StandardCharsets.UTF_8));
    }

    private static String readCookie(HttpServletRequest request, String name) {
        final Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (final Cookie cookie : cookies) {
            if (name.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private static ResponseCookie.ResponseCookieBuilder sessionCookie(String value) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path("/");
    }

    private static ResponseCookie.ResponseCookieBuilder csrfCookie(String value) {
        return ResponseCookie.from(CSRF_COOKIE, value)
                // The double-submit token must be readable by JavaScript to echo it in X-XSRF-TOKEN.
                .httpOnly(false) // NOSONAR
                .secure(true)
                .sameSite("Lax")
                .path("/");
    }

    private static Duration validLifetime(Duration lifetime) {
        if (lifetime == null || lifetime.isNegative() || lifetime.isZero() || lifetime.getSeconds() == 0) {
            throw new IllegalArgumentException("Browser session lifetime must be at least one second.");
        }
        return lifetime;
    }

    private static void validateToken(String token) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Browser session token must not be blank.");
        }
        for (int index = 0; index < token.length(); index++) {
            final char character = token.charAt(index);
            if (Character.isISOControl(character) || character == ';' || character == ',' || character == ' ') {
                throw new IllegalArgumentException("Browser session token contains an unsafe character.");
            }
        }
    }
}
