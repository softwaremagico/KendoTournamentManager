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
import com.softwaremagico.kt.core.controller.models.ParticipantReducedDTO;
import com.softwaremagico.kt.core.controller.models.TemporalToken;
import com.softwaremagico.kt.core.controller.models.Token;
import com.softwaremagico.kt.core.providers.AuthenticatedUserProvider;
import com.softwaremagico.kt.core.providers.TournamentProvider;
import com.softwaremagico.kt.logger.JwtFilterLogger;
import com.softwaremagico.kt.logger.KendoTournamentLogger;
import com.softwaremagico.kt.logger.RestServerLogger;
import com.softwaremagico.kt.persistence.entities.AuthenticatedUser;
import com.softwaremagico.kt.persistence.entities.IAuthenticatedUser;
import com.softwaremagico.kt.persistence.entities.Tenant;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.AuthenticatedUserRepository;
import com.softwaremagico.kt.persistence.repositories.TenantRepository;
import com.softwaremagico.kt.rest.controllers.AuthenticatedUserController;
import com.softwaremagico.kt.rest.exceptions.GuestDisabledException;
import com.softwaremagico.kt.rest.exceptions.InvalidRequestException;
import com.softwaremagico.kt.rest.security.dto.AuthGuestRequest;
import com.softwaremagico.kt.rest.security.dto.AuthRequest;
import com.softwaremagico.kt.rest.security.dto.CreateUserRequest;
import com.softwaremagico.kt.rest.security.dto.UpdatePasswordRequest;
import com.softwaremagico.kt.security.AvailableRole;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Collection;
import java.util.List;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

@RestController
@RequestMapping(value = "/auth")
public class AuthApi {
    private static final int MAX_WAITING_SECONDS = 10;
    private static final long MILLIS = 1000L;
    private static final String USER_NOT_FOUND_MESSAGE = "User '%s' not found!";
    public static final String SESSION_HEADER = "X-Session";
    private final AuthenticationManager authenticationManager;
    private final JwtTokenUtil jwtTokenUtil;
    private final AuthenticatedUserController authenticatedUserController;
    private final BruteForceService bruteForceService;
    private final AuthenticatedUserProvider authenticatedUserProvider;
    private final ParticipantController participantController;

    private final TournamentProvider tournamentProvider;
    private final TenantRepository tenantRepository;
    private final AuthenticatedUserRepository authenticatedUserRepository;

    private final SecureRandom random = new SecureRandom();

    private final boolean guestEnabled;

    @Value("${enable.tenancy:true}")
    private boolean tenancyEnabled = true;

    private final Set<UserAdminGeneratedListener> userAdminGeneratedListeners = new HashSet<>();

    public interface UserAdminGeneratedListener {
        void generated(String username);
    }

    @Autowired
    @SuppressWarnings("java:S107") // NOSONAR - Security collaborators are explicit constructor dependencies.
    public AuthApi(AuthenticationManager authenticationManager, JwtTokenUtil jwtTokenUtil,
                   AuthenticatedUserController authenticatedUserController, BruteForceService bruteForceService,
                   AuthenticatedUserProvider authenticatedUserProvider,
                   ParticipantController participantController, TournamentProvider tournamentProvider,
                   TenantRepository tenantRepository, AuthenticatedUserRepository authenticatedUserRepository,
                   @Value("${enable.guest.user:false}") String guestUsersEnabled) {
        this.authenticationManager = authenticationManager;
        this.jwtTokenUtil = jwtTokenUtil;
        this.authenticatedUserController = authenticatedUserController;
        this.bruteForceService = bruteForceService;
        this.authenticatedUserProvider = authenticatedUserProvider;
        this.participantController = participantController;
        this.tournamentProvider = tournamentProvider;
        this.tenantRepository = tenantRepository;
        this.authenticatedUserRepository = authenticatedUserRepository;
        this.guestEnabled = Boolean.parseBoolean(guestUsersEnabled);
    }

    /**
     * Kept for unit tests that do not require a tenant repository.
     */
    @SuppressWarnings("java:S107") // NOSONAR - Test constructor keeps the Spring collaborators explicit.
    public AuthApi(AuthenticationManager authenticationManager, JwtTokenUtil jwtTokenUtil,
                   AuthenticatedUserController authenticatedUserController, BruteForceService bruteForceService,
                   AuthenticatedUserProvider authenticatedUserProvider,
                   ParticipantController participantController, TournamentProvider tournamentProvider,
                   String guestUsersEnabled) {
        this(authenticationManager, jwtTokenUtil, authenticatedUserController, bruteForceService, authenticatedUserProvider,
            participantController, tournamentProvider, null, null, guestUsersEnabled);
    }

    @SuppressWarnings("java:S2696")
    public void addUserAdminGeneratedListeners(UserAdminGeneratedListener listener) {
        userAdminGeneratedListeners.add(listener);
    }

    @Operation(summary = "Gets the JWT Token into the headers.")
    @PostMapping(path = "/public/login", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<IAuthenticatedUser> login(@Valid @RequestBody AuthRequest request, HttpServletRequest httpRequest) {
        final String ip = getClientIP(httpRequest);
        if (bruteForceService.isBlocked(ip)) {
            return getLockedResponse(ip);
        }
        if (tenantRepository == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        // Tenancy disabled means every user belongs to the single Default tenant.
        final Tenant tenant = tenancyEnabled ? resolveLastTenant(request.getUsername())
                : tenantRepository.findById(TenantContext.LEGACY_TENANT_ID).orElse(null);

        // An unauthenticated caller must never be able to create the first
        // SUPER_ADMIN. Bootstrap the platform administrator only through the
        // explicitly configured bootstrap.super-admin.* credentials.
        if (authenticatedUserRepository != null && authenticatedUserRepository.count() == 0) {
            RestServerLogger.severe(this.getClass(),
                    "No users exist. Configure bootstrap.super-admin.username/password before starting the application.");
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }

        if (tenant == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        TenantContext.setTenantId(tenant.getId());
        try {
            //We verify the provided credentials using the authentication manager
            RestServerLogger.debug(this.getClass(), "Trying to log in with '" + request.getUsername() + "'.");
            final Authentication authenticate = authenticationManager
                .authenticate(new UsernamePasswordAuthenticationToken(request.getUsername(), request.getPassword()));
            RestServerLogger.debug(this.getClass(), "User '" + request.getUsername().replaceAll("[\n\r\t]", "_") + "' authenticated.");

            return getAuthenticatedLoginResponse(authenticate, ip, BrowserSessionCookie.isCookieMode(httpRequest));
        } catch (BadCredentialsException ex) {
            RestServerLogger.warning(this.getClass(), "Invalid credentials set from IP '{}' ({}).", ip, ex.getMessage());
            bruteForceService.loginFailed(ip);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        } finally {
            TenantContext.clear();
        }
    }

    private Tenant resolveLastTenant(String username) {
        final List<AuthenticatedUser> users = authenticatedUserProvider.findAllByUsername(username);
        if (users.isEmpty()) {
            return tenantRepository.findById(TenantContext.LEGACY_TENANT_ID)
                    .or(() -> tenantRepository.findByNameAndActiveTrue(TenantContext.LEGACY_TENANT_NAME))
                    .orElse(null);
        }
        final AuthenticatedUser user = users.getFirst();
        return java.util.stream.Stream.concat(java.util.stream.Stream.of(user.getLastTenantId(), user.getTenantId()),
                        authenticatedUserProvider.getTenantIds(user).stream())
                .filter(Objects::nonNull).distinct().map(tenantRepository::findById)
                .flatMap(java.util.Optional::stream).filter(Tenant::isActive).findFirst().orElse(null);
    }

    @Operation(summary = "Gets a JWT Token for guest users.")
    @PostMapping(path = "/public/login/guest", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<IAuthenticatedUser> loginAsGuest(@RequestBody AuthGuestRequest request, HttpServletRequest httpRequest) {
        final String ip = getClientIP(httpRequest);
        if (!guestEnabled) {
            throw new GuestDisabledException(this.getClass(), "Guest user is disabled.");
        }
        try {
            // An anonymous caller must present the signed capability embedded in the
            // QR code. Otherwise a raw tournament ID could be used as a cross-tenant
            // selector against an unfiltered repository query.
            final Integer ticketTenantId = jwtTokenUtil.validateGuestTicket(request.getTicket(), request.getTournamentId());
            if (ticketTenantId == null) {
                throw new GuestDisabledException(this.getClass(), "Invalid guest ticket.");
            }
            // Set the trusted tenant before loading anything tied to the tournament.
            TenantContext.setTenantId(ticketTenantId);
            final Tournament tournament = tournamentProvider.get(request.getTournamentId()).orElseThrow(() ->
                new GuestDisabledException(this.getClass(), String.format("User '%s' is not allowed!", AuthenticatedUserProvider.GUEST_USER)));
            final Integer tournamentTenantId = tournament.getTenantId() == null
                    ? TenantContext.LEGACY_TENANT_ID : tournament.getTenantId();
            if (!ticketTenantId.equals(tournamentTenantId)) {
                throw new GuestDisabledException(this.getClass(), "Invalid guest ticket.");
            }
            if (!Integer.valueOf(tournament.getGuestInvitationVersion()).equals(jwtTokenUtil.getGuestTicketVersion(request.getTicket()))) {
                throw new GuestDisabledException(this.getClass(), "Guest ticket has been revoked.");
            }
            if (tournament.isLocked()) {
                throw new GuestDisabledException(this.getClass(), "Tournament is finished and guest users are not allowed any more.");
            }
            final IAuthenticatedUser user = authenticatedUserProvider.findByUsername(AuthenticatedUserProvider.GUEST_USER)
                .orElseThrow(() -> new GuestDisabledException(this.getClass(),
                    String.format(USER_NOT_FOUND_MESSAGE, AuthenticatedUserProvider.GUEST_USER)));
            // getJwtGuestExpirationTime() is an absolute timestamp for the Expires header,
            // while generateAccessToken expects a relative duration.
            final long expiresAt = jwtTokenUtil.getJwtGuestExpirationTime();
            final String jwtToken = jwtTokenUtil.generateAccessToken(user, ip, jwtTokenUtil.getJwtGuestExpirationDuration());

            //We generate the JWT token and return it as a response header along with the user identity information in the response body.
            return ResponseEntity.ok()
                .headers(loginHeaders(jwtToken, expiresAt, httpRequest))
                .body(user);
        } catch (BadCredentialsException ex) {
            RestServerLogger.warning(this.getClass(), "Invalid credentials set from IP '{}' ({}).", ip, ex.getMessage());
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        } finally {
            TenantContext.clear();
        }
    }

    private ResponseEntity<IAuthenticatedUser> getLockedResponse(String ip) {
        RestServerLogger.warning(this.getClass(), "Too many attempts from IP '{}' .", ip);
        final HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, bruteForceService.getRetryAfterSeconds(ip))));
        return new ResponseEntity<>(headers, HttpStatus.TOO_MANY_REQUESTS);
    }

    private ResponseEntity<IAuthenticatedUser> getAuthenticatedLoginResponse(Authentication authenticate, String ip, boolean cookieMode) {
        try {
            final IAuthenticatedUser user = authenticatedUserProvider.findByUsername(authenticate.getName()).orElseThrow(() ->
                new UsernameNotFoundException(String.format(USER_NOT_FOUND_MESSAGE, authenticate.getName())));
            final long jwtExpiration = jwtTokenUtil.getJwtExpirationTime();
            final String jwtToken = jwtTokenUtil.generateAccessToken(user, ip);
            bruteForceService.loginSucceeded(ip);

            return ResponseEntity.ok()
                .headers(cookieMode ? AuthResponseHeaders.forBrowser(jwtTokenUtil, jwtToken, jwtExpiration)
                        : AuthResponseHeaders.forBearer(jwtTokenUtil, jwtToken, jwtExpiration))
                .body(user);
        } catch (UsernameNotFoundException ex) {
            RestServerLogger.warning(this.getClass(), "Bad credentials ({}) .", ex.getMessage());
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
    }

    @Operation(summary = "Creates a jwt token for a participant.")
    @PostMapping(value = "/public/participant/token", produces = MediaType.APPLICATION_JSON_VALUE, consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<IAuthenticatedUser> getToken(@RequestBody TemporalToken temporalToken,
                                                       HttpServletRequest httpRequest) {
        final String ip = getClientIP(httpRequest);
        final Token token = participantController.generateFromToken(temporalToken.getContent());
        TenantContext.setTenantId(token.getTenantId());
        try {

            final ZonedDateTime zdt = token.getExpiration().atZone(ZoneId.systemDefault());
            final long milliseconds = zdt.toInstant().toEpochMilli();

            // Never issue a token that outlives the participant account or the
            // configured validity window. Both values are durations here.
            final long remainingAccountTime = Math.max(0, milliseconds - System.currentTimeMillis());
            final long jwtDuration = Math.min(jwtTokenUtil.getJwtParticipantExpirationDuration(), remainingAccountTime);
            final String jwtToken = jwtTokenUtil.generateAccessToken(token.getParticipant(), ip, jwtDuration);

            return ResponseEntity.ok()
                .headers(loginHeaders(jwtToken, milliseconds, httpRequest))
                // The exchange endpoint is public: never return the participant's idCard.
                .body(new ParticipantReducedDTO(token.getParticipant()));
        } finally {
            TenantContext.clear();
        }
    }

    @PreAuthorize("hasAuthority(@securityService.adminPrivilege)")
    @Operation(summary = "Gets all users.", security = @SecurityRequirement(name = "bearerAuth"))
    @GetMapping(path = "/register", produces = MediaType.APPLICATION_JSON_VALUE)
    public Collection<AuthenticatedUser> getAll(HttpServletRequest httpRequest) {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "Listing users requested from '{}'.", getClientIP(httpRequest));
        }
        return authenticatedUserController.findAll();
    }


    @PreAuthorize("hasAuthority(@securityService.adminPrivilege)")
    @Operation(summary = "Registers a user.", security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(path = "/register", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public AuthenticatedUser register(@RequestBody CreateUserRequest request, Authentication authentication, HttpServletRequest httpRequest) {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "User register requested from '{}'.", getClientIP(httpRequest));
        }
        rejectPlatformRoles(request);
        return authenticatedUserController.createUser(authentication.getName(), request);
    }

    @PreAuthorize("hasAuthority(@securityService.adminPrivilege)")
    @Operation(summary = "Updates a user.", security = @SecurityRequirement(name = "bearerAuth"))
    @PatchMapping(path = "/register", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public AuthenticatedUser update(@RequestBody CreateUserRequest request, Authentication authentication, HttpServletRequest httpRequest) {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "User update requested from '{}'.", getClientIP(httpRequest));
        }
        rejectPlatformRoles(request);
        return authenticatedUserController.updateUser(authentication.getName(), request);
    }

    @PreAuthorize("hasAuthority(@securityService.adminPrivilege)")
    @Operation(summary = "Deletes a user.", security = @SecurityRequirement(name = "bearerAuth"))
    @DeleteMapping(path = "/register/{username}")
    public void delete(@Parameter(description = "Username of an existing user", required = true) @PathVariable("username") String username,
                       Authentication authentication, HttpServletRequest httpRequest) {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "User delete requested from '{}'.", getClientIP(httpRequest));
        }
        if (Objects.equals(authentication.getName(), username)) {
            throw new InvalidRequestException(this.getClass(), "You cannot delete the current user!");
        }
        authenticatedUserController.deleteUser(authentication.getName(), username);
    }

    private String getClientIP(HttpServletRequest httpRequest) {
        // Forwarded headers are client-controlled unless a trusted proxy sanitises
        // them. With the default forward-headers-strategy=none, getRemoteAddr() is
        // the socket peer and cannot be forged by the caller.
        return httpRequest.getRemoteAddr();
    }

    private void rejectPlatformRoles(CreateUserRequest request) {
        if (request.getRoles() != null && request.getRoles().stream()
            .anyMatch(role -> AvailableRole.SUPER_ADMIN.name().equalsIgnoreCase(role))) {
            throw new InvalidRequestException(this.getClass(), "SUPER_ADMIN can only be provisioned during platform bootstrap.");
        }
    }

    @PreAuthorize("hasAnyAuthority(@securityService.viewerPrivilege, @securityService.editorPrivilege, @securityService.adminPrivilege)")
    @Operation(summary = "Updates a password.", security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(path = "/password", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(value = HttpStatus.ACCEPTED)
    public void updatePassword(@RequestBody UpdatePasswordRequest request, Authentication authentication, HttpServletRequest httpRequest)
        throws InterruptedException {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "Password update requested from '{}'.", getClientIP(httpRequest));
        }
        Thread.sleep(random.nextInt(MAX_WAITING_SECONDS) * MILLIS);
        authenticatedUserController.updatePassword(authentication.getName(), request.getOldPassword(), request.getNewPassword(), authentication.getName());
    }

    @PreAuthorize("hasAuthority(@securityService.adminPrivilege)")
    @Operation(summary = "Updates a password by an admin user. Does not require to know the old password.",
        security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(path = "/{username}/password", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(value = HttpStatus.ACCEPTED)
    public void updateUserPassword(@Parameter(description = "username", required = true)
                                   @PathVariable("username") String username,
                                   @RequestBody UpdatePasswordRequest request, Authentication authentication, HttpServletRequest httpRequest)
        throws InterruptedException {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "Admin password update requested from '{}'.", getClientIP(httpRequest));
        }
        Thread.sleep(random.nextInt(MAX_WAITING_SECONDS) * MILLIS);
        try {
            authenticatedUserController.updatePassword(authentication.getName(), username, request.getNewPassword(), request.getNewPassword());
        } catch (Exception e) {
            KendoTournamentLogger.errorMessage(this.getClass(), e);
        }
    }

    @PreAuthorize("hasAnyAuthority(@securityService.viewerPrivilege, @securityService.editorPrivilege, @securityService.adminPrivilege, "
        + "@securityService.superAdminPrivilege, @securityService.participantPrivilege, @securityService.guestPrivilege)")
    @Operation(summary = "Get roles.", security = @SecurityRequirement(name = "bearerAuth"))
    @GetMapping(path = "/roles", produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(value = HttpStatus.ACCEPTED)
    public Set<String> getRoles(Authentication authentication, HttpServletRequest httpRequest) {
        if (httpRequest != null) {
            RestServerLogger.debug(this.getClass(), "Roles requested from '{}'.", getClientIP(httpRequest));
        }
        return authenticatedUserController.getRoles(authentication.getName());
    }

    @PreAuthorize("hasAnyAuthority(@securityService.viewerPrivilege, @securityService.editorPrivilege, @securityService.adminPrivilege, "
        + "@securityService.participantPrivilege, @securityService.guestPrivilege)")
    @Operation(summary = "Renew JWT Token. POST is preferred; GET is retained for existing Bearer clients.",
            security = @SecurityRequirement(name = "bearerAuth"))
    @RequestMapping(path = "/jwt/renew", method = {RequestMethod.GET, RequestMethod.POST}, produces = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(value = HttpStatus.ACCEPTED)
    public ResponseEntity<Void> getNewJWT(Authentication authentication, HttpServletRequest httpRequest) {
        // Cookie authentication must never renew through GET: a cross-site
        // navigation or subresource could otherwise rotate the session without a
        // CSRF token. POST is used by the browser; Bearer clients may keep GET.
        if ("GET".equalsIgnoreCase(httpRequest.getMethod()) && BrowserSessionCookie.isCookieMode(httpRequest)) {
            return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).build();
        }
        final IAuthenticatedUser user = authenticatedUserProvider.findByUsername(authentication.getName()).orElseThrow(() ->
            new UsernameNotFoundException(String.format(USER_NOT_FOUND_MESSAGE, authentication.getName())));
        final String ip = getClientIP(httpRequest);
        final long jwtExpiration = jwtTokenUtil.getJwtExpirationTime();
        JwtFilterLogger.info(this.getClass(), "Renewing JWT token for '{}' expiring at '{}'.", authentication.getName(),
            Instant.ofEpochMilli(jwtExpiration));
        final String accessToken = jwtTokenUtil.generateAccessToken(user, ip);
        final boolean cookieMode = BrowserSessionCookie.isCookieMode(httpRequest);
        return ResponseEntity.ok()
            .headers(cookieMode ? AuthResponseHeaders.forBrowser(jwtTokenUtil, accessToken, jwtExpiration)
                    : AuthResponseHeaders.forBearer(jwtTokenUtil, accessToken, jwtExpiration))
            .build();
    }

    @Operation(summary = "Clears the browser session cookies.")
    @PostMapping(path = "/logout")
    @ResponseStatus(value = HttpStatus.NO_CONTENT)
    public ResponseEntity<Void> logout() {
        final HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.SET_COOKIE, BrowserSessionCookie.clear().toString());
        headers.add(HttpHeaders.SET_COOKIE, BrowserSessionCookie.clearCsrf().toString());
        headers.add(HttpHeaders.CACHE_CONTROL, "no-store");
        return new ResponseEntity<>(headers, HttpStatus.NO_CONTENT);
    }


    private HttpHeaders loginHeaders(String jwtToken, long expirationTime, HttpServletRequest httpRequest) {
        return BrowserSessionCookie.isCookieMode(httpRequest)
                ? AuthResponseHeaders.forBrowser(jwtTokenUtil, jwtToken, expirationTime)
                : AuthResponseHeaders.forBearer(jwtTokenUtil, jwtToken, expirationTime);
    }
}
