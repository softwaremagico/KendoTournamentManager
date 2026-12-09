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

import org.springframework.http.HttpHeaders;

import java.time.Duration;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Builds the response headers shared by every authentication entry point.
 * <p>
 * Browser (cookie) mode never exposes the access token: it only sets the
 * {@code HttpOnly} session cookie and the double-submit CSRF cookie, together
 * with non-secret metadata (expiry, session correlation id, tenant and roles).
 * Bearer mode keeps returning the legacy {@code Authorization} header so API
 * clients and automated tests remain compatible.
 * </p>
 */
public final class AuthResponseHeaders {
    public static final String TENANT_HEADER = "X-Tenant-Id";
    public static final String ROLES_HEADER = "X-Roles";

    private AuthResponseHeaders() {
    }

    public static HttpHeaders forBrowser(JwtTokenUtil jwtTokenUtil, String jwtToken, long expirationTime) {
        final HttpHeaders headers = metadata(jwtTokenUtil, jwtToken, expirationTime);
        final Duration lifetime = Duration.ofMillis(Math.max(1000L, expirationTime - System.currentTimeMillis()));
        headers.add(HttpHeaders.SET_COOKIE, BrowserSessionCookie.issue(jwtToken, lifetime).toString());
        headers.add(HttpHeaders.SET_COOKIE, BrowserSessionCookie.issueCsrf(BrowserSessionCookie.newCsrfToken(), lifetime).toString());
        return headers;
    }

    public static HttpHeaders forBearer(JwtTokenUtil jwtTokenUtil, String jwtToken, long expirationTime) {
        final HttpHeaders headers = metadata(jwtTokenUtil, jwtToken, expirationTime);
        headers.add(HttpHeaders.AUTHORIZATION, jwtToken);
        return headers;
    }

    public static HttpHeaders forBrowserMetadataOnly(JwtTokenUtil jwtTokenUtil, String jwtToken, long expirationTime) {
        return metadata(jwtTokenUtil, jwtToken, expirationTime);
    }

    private static HttpHeaders metadata(JwtTokenUtil jwtTokenUtil, String jwtToken, long expirationTime) {
        final HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.EXPIRES, String.valueOf(expirationTime));
        headers.add(HttpHeaders.CACHE_CONTROL, "no-store");
        final String session = jwtTokenUtil.getSession(jwtToken);
        if (session != null) {
            headers.add(AuthApi.SESSION_HEADER, session);
        }
        final Integer tenantId = jwtTokenUtil.getTenantId(jwtToken);
        if (tenantId != null) {
            headers.add(TENANT_HEADER, String.valueOf(tenantId));
        }
        final Set<String> roles = jwtTokenUtil.getRoles(jwtToken);
        if (roles != null && !roles.isEmpty()) {
            headers.add(ROLES_HEADER, roles.stream().sorted().collect(Collectors.joining(",")));
        }
        return headers;
    }
}
