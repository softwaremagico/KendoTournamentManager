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

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Stateless CSRF protection for cookie-authenticated requests.
 * <p>
 * Bearer clients are not vulnerable to CSRF because their credentials are not
 * attached automatically by the browser, so their requests are left untouched.
 * Requests authenticated through the session cookie must echo the random value of
 * the {@code XSRF-TOKEN} cookie in the {@code X-XSRF-TOKEN} header: a cross-site
 * attacker can neither read the cookie nor set the custom header on a simple form
 * submission. {@code SameSite} and CORS remain defence in depth, not a substitute.
 * </p>
 * <p>
 * Every state-changing request that carries an {@code Origin} header must also come
 * from the application origin or from an explicitly configured CORS origin. This
 * blocks login CSRF on the public endpoints that do not have a session cookie yet.
 * Non-browser clients that do not send {@code Origin} keep working.
 * </p>
 */
@Component
public class CsrfProtectionFilter extends OncePerRequestFilter {
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");
    private static final int HTTP_PORT = 80;
    private static final int HTTPS_PORT = 443;

    private final Set<String> configuredOrigins;

    public CsrfProtectionFilter(@Value("${server.cors.domains:}") String corsDomains) {
        this.configuredOrigins = corsDomains == null ? Set.of() : Arrays.stream(corsDomains.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty() && !origin.contains("*"))
                .map(CsrfProtectionFilter::normalize)
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (SAFE_METHODS.contains(request.getMethod().toUpperCase(Locale.ROOT))) {
            chain.doFilter(request, response);
            return;
        }
        if (!isAllowedOrigin(request)) {
            reject(response, "Cross-origin request rejected.");
            return;
        }
        // Public endpoints never act on the ambient session, so a stale cookie
        // must not turn a login or a self-registration into a CSRF failure.
        if (!isPublicEndpoint(request) && usesCookieAuthentication(request) && !hasValidCsrfToken(request)) {
            reject(response, "Missing or invalid CSRF token.");
            return;
        }
        chain.doFilter(request, response);
    }

    /**
     * Writes the rejection directly instead of using {@code sendError}. An error
     * dispatch would pass through the security chain again for {@code /error} and
     * replace the intended 403 with a 401 for the anonymous error page.
     */
    private void reject(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("text/plain;charset=UTF-8");
        response.getWriter().write(message);
        response.flushBuffer();
    }

    private static boolean usesCookieAuthentication(HttpServletRequest request) {
        // JwtTokenFilter only sets this attribute when the cookie token was
        // actually validated. An expired or malformed cookie is not an
        // authenticated request and must not block a fresh login.
        return JwtTokenFilter.SOURCE_COOKIE.equals(request.getAttribute(JwtTokenFilter.ATTRIBUTE_AUTH_SOURCE));
    }

    private static boolean isPublicEndpoint(HttpServletRequest request) {
        final String uri = request.getRequestURI();
        if (uri == null) {
            return false;
        }
        final String contextPath = request.getContextPath() == null ? "" : request.getContextPath();
        final String path = contextPath.isEmpty() || !uri.startsWith(contextPath) ? uri : uri.substring(contextPath.length());
        return path.startsWith("/auth/public/") || path.startsWith("/registration/public/");
    }

    private static boolean hasValidCsrfToken(HttpServletRequest request) {
        return BrowserSessionCookie.matches(BrowserSessionCookie.readCsrf(request),
                request.getHeader(BrowserSessionCookie.CSRF_HEADER));
    }

    private boolean isAllowedOrigin(HttpServletRequest request) {
        final String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (origin == null || origin.isBlank()) {
            return true;
        }
        final String normalized = normalize(origin);
        if ("null".equals(normalized)) {
            return false;
        }
        return configuredOrigins.contains(normalized) || normalized.equals(ownOrigin(request));
    }

    private static String ownOrigin(HttpServletRequest request) {
        final String scheme = request.getScheme();
        final String host = request.getServerName();
        final int port = request.getServerPort();
        final boolean defaultPort = "https".equalsIgnoreCase(scheme) && port == HTTPS_PORT
                || "http".equalsIgnoreCase(scheme) && port == HTTP_PORT;
        return normalize(defaultPort ? scheme + "://" + host : scheme + "://" + host + ":" + port);
    }

    private static String normalize(String origin) {
        final String trimmed = origin.trim().toLowerCase(Locale.ROOT);
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }
}
