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

import com.softwaremagico.kt.core.controller.ParticipantController;
import com.softwaremagico.kt.core.providers.AuthenticatedUserProvider;
import com.softwaremagico.kt.core.providers.TournamentProvider;
import com.softwaremagico.kt.persistence.entities.IAuthenticatedUser;
import com.softwaremagico.kt.rest.controllers.AuthenticatedUserController;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

@Test(groups = "authApiUnitTests")
public class AuthApiCookieModeTest {
    private static final long HOUR = 3600000L;

    private AuthenticationManager authenticationManager;
    private JwtTokenUtil jwtTokenUtil;
    private AuthenticatedUserController authenticatedUserController;
    private BruteForceService bruteForceService;
    private AuthenticatedUserProvider authenticatedUserProvider;
    private ParticipantController participantController;
    private TournamentProvider tournamentProvider;
    private AuthApi authApi;
    private IAuthenticatedUser user;

    @BeforeMethod(alwaysRun = true)
    public void setUp() {
        authenticationManager = mock(AuthenticationManager.class);
        jwtTokenUtil = mock(JwtTokenUtil.class);
        authenticatedUserController = mock(AuthenticatedUserController.class);
        bruteForceService = mock(BruteForceService.class);
        authenticatedUserProvider = mock(AuthenticatedUserProvider.class);
        participantController = mock(ParticipantController.class);
        tournamentProvider = mock(TournamentProvider.class);
        authApi = new AuthApi(authenticationManager, jwtTokenUtil, authenticatedUserController, bruteForceService,
                authenticatedUserProvider, participantController, tournamentProvider, "true");

        user = mock(IAuthenticatedUser.class);
        when(authenticatedUserProvider.findByUsername("john")).thenReturn(Optional.of(user));
        when(jwtTokenUtil.getJwtExpirationTime()).thenReturn(System.currentTimeMillis() + HOUR);
        when(jwtTokenUtil.generateAccessToken(user, "127.0.0.1")).thenReturn("header.payload.signature");
        when(jwtTokenUtil.getSession("header.payload.signature")).thenReturn("session-id");
        when(jwtTokenUtil.getTenantId("header.payload.signature")).thenReturn(7);
        when(jwtTokenUtil.getRoles("header.payload.signature")).thenReturn(Set.of("ADMIN", "VIEWER"));
    }

    @Test
    public void renewsWithCookiesWithoutExposingTheToken() {
        final HttpServletRequest request = request(true);
        final Authentication authentication = authentication("john");

        final ResponseEntity<Void> response = authApi.getNewJWT(authentication, request);

        assertEquals(response.getStatusCode().value(), 200);
        assertNull(response.getHeaders().getFirst(HttpHeaders.AUTHORIZATION));
        final List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertNotNull(cookies);
        assertEquals(cookies.size(), 2);
        assertTrue(cookies.stream().anyMatch(cookie -> cookie.startsWith(BrowserSessionCookie.NAME + "=")));
        assertTrue(cookies.stream().anyMatch(cookie -> cookie.startsWith(BrowserSessionCookie.CSRF_COOKIE + "=")));
        assertTrue(cookies.stream().allMatch(cookie -> cookie.contains("Secure") && cookie.contains("SameSite=Lax")));
        assertEquals(response.getHeaders().getFirst(AuthResponseHeaders.TENANT_HEADER), "7");
        assertEquals(response.getHeaders().getFirst(AuthResponseHeaders.ROLES_HEADER), "ADMIN,VIEWER");
        assertNotNull(response.getHeaders().getFirst(HttpHeaders.EXPIRES));
        assertEquals(response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL), "no-store");
    }

    @Test
    public void rejectsCookieAuthenticatedGetRenewal() {
        final HttpServletRequest request = request(true);
        when(request.getMethod()).thenReturn("GET");

        final ResponseEntity<Void> response = authApi.getNewJWT(authentication("john"), request);

        assertEquals(response.getStatusCode().value(), 405);
        assertNull(response.getHeaders().getFirst(HttpHeaders.SET_COOKIE));
        assertNull(response.getHeaders().getFirst(HttpHeaders.AUTHORIZATION));
    }

    @Test
    public void renewsBearerClientsWithLegacyAuthorizationHeader() {
        final HttpServletRequest request = request(false);
        final Authentication authentication = authentication("john");

        final ResponseEntity<Void> response = authApi.getNewJWT(authentication, request);

        assertEquals(response.getHeaders().getFirst(HttpHeaders.AUTHORIZATION), "header.payload.signature");
        assertNull(response.getHeaders().getFirst(HttpHeaders.SET_COOKIE));
    }

    @Test
    public void logoutClearsBothBrowserCookies() {
        final ResponseEntity<Void> response = authApi.logout();

        assertEquals(response.getStatusCode().value(), 204);
        final List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertNotNull(cookies);
        assertEquals(cookies.size(), 2);
        assertTrue(cookies.stream().allMatch(cookie -> cookie.contains("Max-Age=0")));
        assertTrue(cookies.stream().allMatch(cookie -> cookie.contains("Secure") && cookie.contains("SameSite=Lax")));
    }

    @Test
    public void bearerModeKeepsAuthorizationResponseHeader() {
        final HttpHeaders headers = AuthResponseHeaders.forBearer(jwtTokenUtil, "header.payload.signature",
                System.currentTimeMillis() + HOUR);

        assertEquals(headers.getFirst(HttpHeaders.AUTHORIZATION), "header.payload.signature");
        assertNull(headers.getFirst(HttpHeaders.SET_COOKIE));
    }

    @Test
    public void metadataOnlyModeNeverLeaksTheAccessToken() {
        final HttpHeaders headers = AuthResponseHeaders.forBrowserMetadataOnly(jwtTokenUtil, "header.payload.signature",
                System.currentTimeMillis() + HOUR);

        assertNull(headers.getFirst(HttpHeaders.AUTHORIZATION));
        assertNull(headers.getFirst(HttpHeaders.SET_COOKIE));
        assertNotNull(headers.getFirst(AuthResponseHeaders.TENANT_HEADER));
        assertFalse(headers.getFirst(AuthResponseHeaders.ROLES_HEADER).isBlank());
    }

    private Authentication authentication(String name) {
        final Authentication authentication = mock(Authentication.class);
        when(authentication.getName()).thenReturn(name);
        return authentication;
    }

    private HttpServletRequest request(boolean cookieMode) {
        final HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getHeader(HttpHeaders.AUTHORIZATION)).thenReturn(cookieMode ? null : "Bearer old-token");
        when(request.getHeader(BrowserSessionCookie.AUTH_MODE_HEADER)).thenReturn(null);
        when(request.getCookies()).thenReturn(cookieMode
                ? new Cookie[]{new Cookie(BrowserSessionCookie.NAME, "header.payload.signature")}
                : null);
        when(request.getHeader("X-Forwarded-For")).thenReturn(null);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        return request;
    }
}
