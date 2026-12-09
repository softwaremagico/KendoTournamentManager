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
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockHttpServletRequest;
import org.testng.annotations.Test;

import java.time.Duration;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotEquals;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import static org.testng.Assert.expectThrows;

@Test(groups = "browserSessionCookie")
public class BrowserSessionCookieTest {
    @Test
    public void issuesSecureHostOnlyHttpOnlyCookie() {
        final ResponseCookie cookie = BrowserSessionCookie.issue("header.payload.signature", Duration.ofMinutes(10));

        assertEquals(cookie.getName(), "__Host-kendo-session");
        assertEquals(cookie.getValue(), "header.payload.signature");
        assertEquals(cookie.getPath(), "/");
        assertNull(cookie.getDomain());
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.isSecure());
        assertEquals(cookie.getSameSite(), "Lax");
        assertEquals(cookie.getMaxAge(), Duration.ofMinutes(10));
    }

    @Test
    public void clearsCookieWithMatchingSecurityAttributes() {
        final ResponseCookie cookie = BrowserSessionCookie.clear();

        assertEquals(cookie.getName(), BrowserSessionCookie.NAME);
        assertEquals(cookie.getPath(), "/");
        assertNull(cookie.getDomain());
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.isSecure());
        assertEquals(cookie.getSameSite(), "Lax");
        assertEquals(cookie.getMaxAge(), Duration.ZERO);
        assertEquals(cookie.getValue(), "");
    }

    @Test
    public void issuesJavaScriptReadableCsrfCookie() {
        final ResponseCookie cookie = BrowserSessionCookie.issueCsrf("csrf-value", Duration.ofMinutes(10));

        assertEquals(cookie.getName(), BrowserSessionCookie.CSRF_COOKIE);
        assertEquals(cookie.getValue(), "csrf-value");
        assertFalse(cookie.isHttpOnly());
        assertTrue(cookie.isSecure());
        assertEquals(cookie.getSameSite(), "Lax");
    }

    @Test
    public void generatesUnpredictableCsrfTokens() {
        assertNotEquals(BrowserSessionCookie.newCsrfToken(), BrowserSessionCookie.newCsrfToken());
    }

    @Test
    public void detectsCookieModeOnlyWithoutBearerHeader() {
        final MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "a.b.c"));
        assertTrue(BrowserSessionCookie.isCookieMode(request));

        request.addHeader("Authorization", "Bearer a.b.c");
        assertFalse(BrowserSessionCookie.isCookieMode(request));

        final MockHttpServletRequest explicit = new MockHttpServletRequest();
        explicit.addHeader(BrowserSessionCookie.AUTH_MODE_HEADER, BrowserSessionCookie.AUTH_MODE_COOKIE);
        assertTrue(BrowserSessionCookie.isCookieMode(explicit));

        assertFalse(BrowserSessionCookie.isCookieMode(new MockHttpServletRequest()));
    }

    @Test
    public void readsSessionAndCsrfCookies() {
        final MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "session-token"),
                new Cookie(BrowserSessionCookie.CSRF_COOKIE, "csrf-token"));

        assertEquals(BrowserSessionCookie.readSession(request), "session-token");
        assertEquals(BrowserSessionCookie.readCsrf(request), "csrf-token");
        assertNull(BrowserSessionCookie.readSession(new MockHttpServletRequest()));
    }

    @Test
    public void comparesTokensInConstantTime() {
        assertTrue(BrowserSessionCookie.matches("token", "token"));
        assertFalse(BrowserSessionCookie.matches("token", "other"));
        assertFalse(BrowserSessionCookie.matches("token", null));
        assertFalse(BrowserSessionCookie.matches(null, "token"));
    }

    @Test
    public void rejectsUnsafeTokensAndInvalidLifetimes() {
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue(null, Duration.ofMinutes(1)));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue(" ", Duration.ofMinutes(1)));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a.b.c\r\nSet-Cookie:x", Duration.ofMinutes(1)));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a;b", Duration.ofMinutes(1)));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a.b.c", null));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a.b.c", Duration.ZERO));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a.b.c", Duration.ofMillis(1)));
        expectThrows(IllegalArgumentException.class, () -> BrowserSessionCookie.issue("a.b.c", Duration.ofSeconds(-1)));
    }
}
