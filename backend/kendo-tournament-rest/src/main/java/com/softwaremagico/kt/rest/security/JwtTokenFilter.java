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


import com.softwaremagico.kt.core.providers.AuthenticatedUserProvider;
import com.softwaremagico.kt.core.providers.ParticipantProvider;
import com.softwaremagico.kt.logger.JwtFilterLogger;
import com.softwaremagico.kt.persistence.entities.AuthenticatedUser;
import com.softwaremagico.kt.persistence.entities.IAuthenticatedUser;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.repositories.TenantRepository;
import com.softwaremagico.kt.rest.exceptions.InvalidIpException;
import com.softwaremagico.kt.rest.exceptions.InvalidJwtException;
import com.softwaremagico.kt.rest.exceptions.InvalidMacException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.ObjectUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Servlet filter that validates the JWT Bearer token on every incoming HTTP request.
 * <p>
 * The filter runs once per request ({@link OncePerRequestFilter}). It:
 * </p>
 * <ol>
 *   <li>Extracts the {@code Authorization: Bearer &lt;token&gt;} header, or the
 *       host-only browser session cookie when no Authorization header is present.</li>
 *   <li>Validates the token signature and expiration via {@link JwtTokenUtil}.</li>
 *   <li>Optionally verifies that the client IP stored in the token matches the
 *       request source IP (enabled via {@code jwt.ip.check=true}).</li>
 *   <li>Optionally verifies the MAC address for additional network-level binding
 *       when available.</li>
 *   <li>If all checks pass, sets a {@link UsernamePasswordAuthenticationToken} in
 *       the {@link SecurityContextHolder} to authenticate the request.</li>
 * </ol>
 * <p>
 * When {@code enable.participant.access=true}, participant accounts can also
 * obtain and use JWT tokens with reduced privileges (VIEWER role).
 * </p>
 * <p>
 * The client IP is taken exclusively from {@code HttpServletRequest#getRemoteAddr()}.
 * Proxy headers are ignored so they cannot be spoofed by an anonymous caller.
 * </p>
 */
@Component
public class JwtTokenFilter extends OncePerRequestFilter {
    public static final String ATTRIBUTE_AUTH_SOURCE = "kendo.auth.source";
    public static final String ATTRIBUTE_TOKEN = "kendo.auth.token";
    public static final String SOURCE_BEARER = "bearer";
    public static final String SOURCE_COOKIE = "cookie";

    private final boolean checkClientIp;
    private final boolean participantAccess;

    private final JwtTokenUtil jwtTokenUtil;
    private final AuthenticatedUserProvider authenticatedUserProvider;

    private final ParticipantProvider participantProvider;

    private final NetworkController networkController;
    private final TenantRepository tenantRepository;

    @Autowired
    public JwtTokenFilter(@Value("${jwt.ip.check:false}") String ipCheck, @Value("${enable.participant.access:false}") String participantAccess,
                          JwtTokenUtil jwtTokenUtil, AuthenticatedUserProvider authenticatedUserProvider,
                          ParticipantProvider participantProvider,
                          NetworkController networkController, TenantRepository tenantRepository) {
        this.jwtTokenUtil = jwtTokenUtil;
        this.authenticatedUserProvider = authenticatedUserProvider;
        this.participantProvider = participantProvider;
        this.checkClientIp = Boolean.parseBoolean(ipCheck);
        this.participantAccess = Boolean.parseBoolean(participantAccess);
        this.networkController = networkController;
        this.tenantRepository = tenantRepository;
    }

    /**
     * Convenience constructor for isolated unit tests without persistence.
     */
    public JwtTokenFilter(String ipCheck, String participantAccess, JwtTokenUtil jwtTokenUtil,
                          AuthenticatedUserProvider authenticatedUserProvider, ParticipantProvider participantProvider,
                          NetworkController networkController) {
        this(ipCheck, participantAccess, jwtTokenUtil, authenticatedUserProvider, participantProvider, networkController, null);
    }

    @Override
    public void doFilterInternal(HttpServletRequest request,
                                 HttpServletResponse response,
                                 FilterChain chain)
            throws ServletException, IOException {
        // A present Authorization header always takes precedence. Falling back to
        // the ambient cookie when a forged header is supplied would let an
        // attacker cross-site request bypass the cookie CSRF check.
        final String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        final String token;
        final String source;
        if (header != null) {
            if (!header.startsWith("Bearer ")) {
                continueWithoutAuthentication(request, response, chain, false);
                return;
            }
            token = header.substring("Bearer ".length()).trim();
            source = SOURCE_BEARER;
        } else {
            token = BrowserSessionCookie.readSession(request);
            source = SOURCE_COOKIE;
        }
        if (ObjectUtils.isEmpty(token)) {
            continueWithoutAuthentication(request, response, chain, true);
            return;
        }
        if (!validateToken(token, request, response, chain)) {
            return;
        }

        request.setAttribute(ATTRIBUTE_AUTH_SOURCE, source);
        request.setAttribute(ATTRIBUTE_TOKEN, token);
        logTokenDetails(token);
        try {
            authenticate(request, token);
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    private void continueWithoutAuthentication(HttpServletRequest request, HttpServletResponse response,
                                               FilterChain chain, boolean logMissing) throws ServletException, IOException {
        try {
            chain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
        if (logMissing) {
            logMissingBearerToken(request);
        } else {
            JwtFilterLogger.debug(this.getClass(), "Unsupported Authorization scheme ignored");
        }
    }

    private void logMissingBearerToken(HttpServletRequest request) {
        if (request.getContextPath() != null && !request.getContextPath().contains("health-check")) {
            JwtFilterLogger.debug(this.getClass(), "No Bearer token found on headers");
        }
    }

    /**
     * Validates the JWT token. If invalid, propagates the filter chain and throws when needed.
     *
     * @return {@code true} if the token is valid and the request processing should continue.
     */
    private boolean validateToken(String token, HttpServletRequest request, HttpServletResponse response, FilterChain chain) {
        if (this.jwtTokenUtil.validate(token)) {
            return true;
        }
        JwtFilterLogger.errorMessage(this.getClass(), "JWT token invalid!");
        try {
            chain.doFilter(request, response);
        } catch (Exception _) {
            //No other filters validates it.
            throw new InvalidJwtException(this.getClass(), "Invalid JWT token issued.");
        }
        return false;
    }

    private void logTokenDetails(String token) {
        if (JwtFilterLogger.isDebugEnabled()) {
            JwtFilterLogger.debug(this.getClass(), """
                            JWT Obtained:
                            Expiration date: '{}'
                            User id: '{}'
                            Username: '{}'
                            Session: '{}'
                            Ip: '{}'
                            MAC: '{}'
                            """,
                    this.jwtTokenUtil.getExpirationDate(token), this.jwtTokenUtil.getUserId(token), this.jwtTokenUtil.getUsername(token),
                    this.jwtTokenUtil.getSession(token), this.jwtTokenUtil.getUserIp(token), this.jwtTokenUtil.getHostMac(token));
        }
    }

    /**
     * Resolves the user identity, validates ip/mac binding and sets the authentication on the security context.
     */
    private void authenticate(HttpServletRequest request, String token) {
        final Integer tenantId = this.jwtTokenUtil.getTenantId(token);
        if (tenantId == null) {
            throw new InvalidJwtException(this.getClass(), "JWT token does not define a tenant.");
        }
        if (tenantRepository != null && !tenantRepository.existsByIdAndActiveTrue(tenantId)) {
            throw new InvalidJwtException(this.getClass(), "JWT token tenant is inactive.");
        }
        TenantContext.setTenantId(tenantId);
        // Get user identity and set it on the spring security context
        final IAuthenticatedUser user = this.authenticatedUserProvider.findByUsername(this.jwtTokenUtil.getUsername(token)).orElse(null);

        //Check if is a participant access.
        boolean participantUser = false;
        final UserDetails userDetails;
        if (user == null && this.participantAccess) {
            userDetails = this.participantProvider.findByTokenUsername(this.jwtTokenUtil.getUsername(token)).orElse(null);
            participantUser = true;
        } else {
            //It is a standard user
            userDetails = (UserDetails) user;
        }

        if (userDetails == null || user instanceof AuthenticatedUser authenticatedUser
                && !AuthenticatedUserProvider.GUEST_USER.equals(authenticatedUser.getUsername())
                && !authenticatedUserProvider.belongsToTenant(authenticatedUser, tenantId)) {
            throw new InvalidJwtException(this.getClass(), "JWT token tenant does not match the authenticated user.");
        }
        if (!userDetails.isAccountNonExpired() || !userDetails.isAccountNonLocked()
                || !userDetails.isCredentialsNonExpired() || !userDetails.isEnabled()) {
            throw new InvalidJwtException(this.getClass(), "JWT token belongs to a disabled or expired account.");
        }
        if (user instanceof AuthenticatedUser authenticatedUser) {
            authenticatedUser.setTenantId(tenantId);
        }

        validateIpAndMac(request, token, participantUser);

        final UsernamePasswordAuthenticationToken
                authentication = new UsernamePasswordAuthenticationToken(
                userDetails, null,
                userDetails.getAuthorities()
        );
        authentication.setDetails(
                new WebAuthenticationDetailsSource().buildDetails(request)
        );

        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    private void validateIpAndMac(HttpServletRequest request, String token, boolean participantUser) {
        final String userTokenIp = this.jwtTokenUtil.getUserIp(token);
        final List<String> clientIps = this.getClientIpAddress(request);
        final boolean invalidIp = userTokenIp == null || userTokenIp.isEmpty()
                || clientIps.stream().filter(Objects::nonNull).noneMatch(ip -> ip.equals(userTokenIp));
        if (this.checkClientIp && !participantUser && invalidIp) {
            throw new InvalidIpException(this.getClass(), "User token issued for ip '" + userTokenIp + "'.");
        }

        final String hostMac = this.networkController.getHostMac();
        if (this.checkClientIp && !participantUser && hostMac != null && !hostMac.isEmpty()
                && !Objects.equals(this.jwtTokenUtil.getHostMac(token), hostMac)) {
            throw new InvalidMacException(this.getClass(), "User token issued for ip '" + userTokenIp + "'.");
        }
    }

    private List<String> getClientIpAddress(HttpServletRequest request) {
        // Only the verified remote address is used. Forwarded headers can be
        // forged by the client and must never influence token binding or
        // brute-force bookkeeping.
        return Collections.singletonList(request.getRemoteAddr());
    }
}
