package com.softwaremagico.kt.rest.security;

/*-
 * #%L
 * Kendo Tournament Manager (Rest)
 * %%
 * Copyright (C) 2021 - 2026 SoftwareMagico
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
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Bounds anonymous registration requests before JSON deserialization. */
@Component
public class PublicRegistrationLimitFilter extends OncePerRequestFilter {
    private static final int MAX_REQUESTS = 30;
    private static final int MAX_CLIENTS = 10000;
    private static final long WINDOW_MILLIS = 60000L;
    private static final long MILLIS_PER_SECOND = 1000L;
    private static final int MAX_BODY_BYTES = 16 * 1024;
    private static final int MAX_INVITATION_LENGTH = 4096;
    private static final int MAX_HEADER_BYTES = 16 * 1024;
    private final int maxRequests;
    private final Map<String, Window> clients = new HashMap<>();
    private long nextCleanup;

    public PublicRegistrationLimitFilter() {
        this(MAX_REQUESTS);
    }

    @Autowired
    public PublicRegistrationLimitFilter(@Value("${registration.public.max-requests-per-minute:30}") int maxRequests) {
        if (maxRequests <= 0) {
            throw new IllegalArgumentException("registration.public.max-requests-per-minute must be positive.");
        }
        this.maxRequests = maxRequests;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(request.getContextPath() + "/registration/public/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        final long retryAfter = retryAfter(request.getRemoteAddr());
        if (retryAfter > 0) {
            response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(retryAfter));
            response.sendError(HttpStatus.TOO_MANY_REQUESTS.value());
            return;
        }
        final String invitation = request.getHeader("X-Registration-Invitation");
        long headerBytes = 0;
        final var names = request.getHeaderNames();
        while (names != null && names.hasMoreElements()) {
            final String name = names.nextElement();
            final var values = request.getHeaders(name);
            while (values.hasMoreElements()) {
                headerBytes += name.getBytes(StandardCharsets.UTF_8).length
                        + values.nextElement().getBytes(StandardCharsets.UTF_8).length;
            }
        }
        if ((invitation != null && invitation.length() > MAX_INVITATION_LENGTH) || headerBytes > MAX_HEADER_BYTES) {
            response.sendError(HttpStatus.REQUEST_HEADER_FIELDS_TOO_LARGE.value());
            return;
        }
        if (!"POST".equals(request.getMethod())) {
            chain.doFilter(request, response);
            return;
        }
        final byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
        if (body.length > MAX_BODY_BYTES) {
            response.sendError(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            return;
        }
        chain.doFilter(new BufferedRequest(request, body), response);
    }

    private synchronized long retryAfter(String client) {
        final long now = System.currentTimeMillis();
        if (now >= nextCleanup) {
            clients.entrySet().removeIf(entry -> now - entry.getValue().start() >= WINDOW_MILLIS);
            nextCleanup = now + WINDOW_MILLIS;
        }
        Window window = clients.get(client);
        if (window != null && now - window.start() >= WINDOW_MILLIS) {
            clients.remove(client);
            window = null;
        }
        if (window == null) {
            if (clients.size() >= MAX_CLIENTS) {
                return WINDOW_MILLIS / MILLIS_PER_SECOND;
            }
            window = new Window(now, 0);
        }
        if (window.count() >= maxRequests) {
            return Math.max(1, (WINDOW_MILLIS - (now - window.start()) + MILLIS_PER_SECOND - 1) / MILLIS_PER_SECOND);
        }
        clients.put(client, new Window(window.start(), window.count() + 1));
        return 0;
    }

    private record Window(long start, int count) {
    }

    private static final class BufferedRequest extends HttpServletRequestWrapper {
        private final byte[] body;

        private BufferedRequest(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            final ByteArrayInputStream input = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public int read() {
                    return input.read();
                }

                @Override
                public boolean isFinished() {
                    return input.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException("Asynchronous reads are not supported.");
                }
            };
        }
    }
}
