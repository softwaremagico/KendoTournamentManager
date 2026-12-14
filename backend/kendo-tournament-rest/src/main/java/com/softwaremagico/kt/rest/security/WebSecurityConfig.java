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

import com.softwaremagico.kt.logger.RestServerLogger;
import com.softwaremagico.kt.security.AvailableRole;
import com.softwaremagico.kt.websockets.WebSocketConfiguration;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Collections;
import java.util.List;

/**
 * Spring Security configuration for the Kendo Tournament Manager REST API.
 * <p>
 * Security is implemented as a stateless, JWT-based scheme:
 * </p>
 * <ul>
 *   <li>All public paths ({@link #AUTH_WHITELIST}) are permitted without a token,
 *       including Swagger UI, the {@code /} namespace and WebSocket
 *       endpoints (which apply their own security through
 *       {@link WebSocketSecurityConfig}).</li>
 *   <li>Every other endpoint requires a valid {@code Authorization: Bearer} header
 *       or the host-only browser session cookie. Tokens are validated by
 *       {@link JwtTokenFilter} which is inserted before
 *       {@link UsernamePasswordAuthenticationFilter} in the filter chain.</li>
 *   <li>State-changing cookie-authenticated requests are checked by
 *       {@link CsrfProtectionFilter} using a double-submit token; Bearer clients
 *       are unaffected because they never rely on ambient browser credentials.</li>
 *   <li>Sessions are stateless; no HTTP session is ever created by Spring Security.</li>
 * </ul>
 * <p>
 * CORS is configured through {@link #generateCorsConfigurationSource()} and accepts
 * only the explicit origins supplied via the {@code server.cors.domains} property.
 * When no origins are configured, cross-origin requests are rejected (same-origin
 * only), which is the safe default for production deployments behind a reverse proxy.
 * </p>
 * <p>
 * Passwords are encoded with BCrypt (work-factor 10).
 * </p>
 */

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(
        securedEnabled = true,
        jsr250Enabled = true
)
public class WebSecurityConfig {
    private static final String[] AUTH_WHITELIST = {
            // -- Swagger
            "/v3/api-docs/**", "/swagger-ui/**",
            // Own
            "/",
            "/info/**",
            "/*/public/**",
            // Logout must always be able to clear expired browser cookies.
            "/auth/logout",
            // Container probes. They only expose the aggregated status.
            "/actuator/health/liveness", "/actuator/health/readiness",
            //Websockets uses custom security.
            WebSocketConfiguration.SOCKETS_STOMP_URL + "/**"
    };

    private final JwtTokenFilter jwtTokenFilter;
    private final CsrfProtectionFilter csrfProtectionFilter;

    @Value("${server.cors.domains:}")
    private List<String> serverCorsDomains;

    @Autowired
    public WebSecurityConfig(JwtTokenFilter jwtTokenFilter, CsrfProtectionFilter csrfProtectionFilter) {
        this.jwtTokenFilter = jwtTokenFilter;
        this.csrfProtectionFilter = csrfProtectionFilter;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }


    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authenticationConfiguration) {
        //Will use the bean KendoUserDetailsService.
        return authenticationConfiguration.getAuthenticationManager();
    }


    @Bean
    @SuppressWarnings("java:S4502")
    public SecurityFilterChain filterChain(HttpSecurity http) {
        http
                //Disable cors headers
                .cors(cors -> cors.configurationSource(generateCorsConfigurationSource()))
                // Spring Security's built-in CSRF is disabled because the API is
                // stateless and only cookie-authenticated requests need protection.
                // CsrfProtectionFilter applies the double-submit check to those
                // requests while leaving Bearer clients untouched.
                .csrf(AbstractHttpConfigurer::disable)
                //Sessions should be stateless
                .sessionManagement(httpSecuritySessionManagementConfigurer ->
                        httpSecuritySessionManagementConfigurer.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(httpSecurityExceptionHandlingConfigurer ->
                        httpSecurityExceptionHandlingConfigurer
                                .authenticationEntryPoint((request, response, ex) -> {
                                    RestServerLogger.severe(this.getClass(), ex.getMessage());
                                    response.sendError(HttpServletResponse.SC_UNAUTHORIZED, ex.getMessage());
                                })
                                .accessDeniedHandler((request, response, ex) -> {
                                    RestServerLogger.severe(this.getClass(), ex.getMessage());
                                    response.sendError(HttpServletResponse.SC_FORBIDDEN, ex.getMessage());
                                })
                )
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(AUTH_WHITELIST).permitAll()
                        // Detailed health, metrics and any other actuator endpoint are
                        // reserved for administrators; anonymous clients only see the
                        // public liveness and readiness probes above.
                        .requestMatchers("/actuator/**").hasAnyAuthority(
                                AvailableRole.ADMIN.name(), AvailableRole.SUPER_ADMIN.name())
                        .anyRequest().authenticated())
                .addFilterBefore(this.jwtTokenFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(this.csrfProtectionFilter, JwtTokenFilter.class);
        return http.build();
    }


    private CorsConfigurationSource generateCorsConfigurationSource() {
        final CorsConfiguration configuration = new CorsConfiguration();
        // Only register origins that were explicitly configured. An empty list means
        // no cross-origin request is allowed; a wildcard is never accepted.
        final List<String> allowedOrigins = serverCorsDomains == null
                ? Collections.emptyList()
                : serverCorsDomains.stream()
                        .filter(origin -> origin != null && !origin.isBlank() && !origin.contains("*"))
                        .toList();
        configuration.setAllowedOrigins(allowedOrigins);
        configuration.setAllowedOriginPatterns(Collections.emptyList());
        configuration.setAllowCredentials(!allowedOrigins.isEmpty());
        configuration.addAllowedHeader("*");
        configuration.addAllowedMethod("*");
        configuration.addExposedHeader(HttpHeaders.AUTHORIZATION);
        configuration.addExposedHeader(HttpHeaders.EXPIRES);
        configuration.addExposedHeader(AuthApi.SESSION_HEADER);
        configuration.addExposedHeader(AuthResponseHeaders.TENANT_HEADER);
        configuration.addExposedHeader(AuthResponseHeaders.ROLES_HEADER);
        final UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
