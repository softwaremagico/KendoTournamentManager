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
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.testng.annotations.Test;

import static org.testng.Assert.assertEquals;

@Test(groups = "csrfProtection")
public class CsrfProtectionFilterTest {
    private static final String CONFIGURED_ORIGIN = "https://app.example.com";

    private final CsrfProtectionFilter filter = new CsrfProtectionFilter(CONFIGURED_ORIGIN + ",*");

    @Test
    public void allowsSafeRequestsWithoutToken() throws Exception {
        final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/tournaments");
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "token"));

        assertEquals(run(request), 200);
    }

    @Test
    public void allowsBearerMutationsWithoutCsrfToken() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer token");
        request.setAttribute(JwtTokenFilter.ATTRIBUTE_AUTH_SOURCE, JwtTokenFilter.SOURCE_BEARER);

        assertEquals(run(request), 200);
    }

    @Test
    public void ignoresUnvalidatedCookiesWhenRequiringCsrf() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "expired-token"));

        assertEquals(run(request), 200);
    }

    @Test
    public void allowsPublicLoginWithAmbientCookieWithoutCsrfToken() throws Exception {
        final MockHttpServletRequest request = cookieMutation();
        request.setRequestURI("/kendo-tournament-backend/auth/public/login");
        request.setContextPath("/kendo-tournament-backend");

        assertEquals(run(request), 200);
    }

    @Test
    public void requiresCsrfForPathThatOnlyLooksPublicInsideAnotherSegment() throws Exception {
        final MockHttpServletRequest request = cookieMutation();
        request.setRequestURI("/kendo-tournament-backend/tournaments/auth/public/1");
        request.setContextPath("/kendo-tournament-backend");

        assertEquals(run(request), 403);
    }

    @Test
    public void rejectsCookieMutationWithoutCsrfToken() throws Exception {
        final MockHttpServletRequest request = cookieMutation();

        assertEquals(run(request), 403);
    }

    @Test
    public void rejectsCookieMutationWithMismatchedCsrfToken() throws Exception {
        final MockHttpServletRequest request = cookieMutation();
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "token"),
                new Cookie(BrowserSessionCookie.CSRF_COOKIE, "expected"));
        request.addHeader(BrowserSessionCookie.CSRF_HEADER, "attacker");

        assertEquals(run(request), 403);
    }

    @Test
    public void allowsCookieMutationWithDoubleSubmitToken() throws Exception {
        final MockHttpServletRequest request = cookieMutation();
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "token"),
                new Cookie(BrowserSessionCookie.CSRF_COOKIE, "expected"));
        request.addHeader(BrowserSessionCookie.CSRF_HEADER, "expected");

        assertEquals(run(request), 200);
    }

    @Test
    public void rejectsMutationFromUnconfiguredOrigin() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.addHeader(HttpHeaders.ORIGIN, "https://evil.example");

        assertEquals(run(request), 403);
    }

    @Test
    public void allowsConfiguredOrigin() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.addHeader(HttpHeaders.ORIGIN, CONFIGURED_ORIGIN);

        assertEquals(run(request), 200);
    }

    @Test
    public void allowsOwnOriginWhenNoCorsDomainConfigured() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.setScheme("https");
        request.setServerName("kendo.local");
        request.setServerPort(443);
        request.addHeader(HttpHeaders.ORIGIN, "https://kendo.local");

        final MockHttpServletResponse response = new MockHttpServletResponse();
        new CsrfProtectionFilter("").doFilter(request, response, new MockFilterChain());
        assertEquals(response.getStatus(), 200);
    }

    @Test
    public void rejectsOpaqueOrigin() throws Exception {
        final MockHttpServletRequest request = mutation("POST");
        request.addHeader(HttpHeaders.ORIGIN, "null");

        assertEquals(run(request), 403);
    }

    private MockHttpServletRequest mutation(String method) {
        return new MockHttpServletRequest(method, "/tournaments");
    }

    private MockHttpServletRequest cookieMutation() {
        final MockHttpServletRequest request = mutation("POST");
        request.setAttribute(JwtTokenFilter.ATTRIBUTE_AUTH_SOURCE, JwtTokenFilter.SOURCE_COOKIE);
        return request;
    }

    private int run(MockHttpServletRequest request) throws Exception {
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }
}
