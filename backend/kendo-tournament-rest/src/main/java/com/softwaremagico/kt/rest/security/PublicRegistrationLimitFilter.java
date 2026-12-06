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
import java.util.ArrayDeque;
import java.util.Deque;

/** Bounds anonymous registration requests before JSON deserialization. */
@Component
public class PublicRegistrationLimitFilter extends OncePerRequestFilter {
    private static final int MAX_REQUESTS = 30;
    private static final int MAX_CLIENTS = 10000;
    private static final long WINDOW_MILLIS = 60000L;
    private static final long MILLIS_PER_SECOND = 1000L;
    private static final int DEFAULT_ACTION_SECONDS = 30;
    private static final int DEFAULT_LOOKUP_LIMIT = 5;
    private static final int MAX_BODY_BYTES = 16 * 1024;
    private static final int MAX_INVITATION_LENGTH = 4096;
    private static final int MAX_HEADER_BYTES = 16 * 1024;
    private final int maxRequests;
    private final Map<String, Window> clients = new HashMap<>();
    private final Map<String, Deque<Long>> actions = new HashMap<>();
    private final long actionWindowMillis;
    private final int lookupLimit;
    private long nextCleanup;

    public PublicRegistrationLimitFilter() {
        this(MAX_REQUESTS, DEFAULT_ACTION_SECONDS, DEFAULT_LOOKUP_LIMIT);
    }

    public PublicRegistrationLimitFilter(int maxRequests) {
        this(maxRequests, DEFAULT_ACTION_SECONDS, DEFAULT_LOOKUP_LIMIT);
    }

    @Autowired
    public PublicRegistrationLimitFilter(@Value("${registration.public.max-requests-per-minute:30}") int maxRequests,
            @Value("${registration.public.action-window-seconds:30}") int seconds,
            @Value("${registration.public.lookup-limit:5}") int lookupLimit) {
        if (maxRequests <= 0 || seconds <= 0 || lookupLimit <= 0) {
            throw new IllegalArgumentException("registration.public.max-requests-per-minute must be positive.");
        }
        this.maxRequests = maxRequests;
        this.actionWindowMillis = seconds * MILLIS_PER_SECOND;
        this.lookupLimit = lookupLimit;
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
        final String path = request.getRequestURI().substring(request.getContextPath().length());
        final int limit = switch (path) {
            case "/registration/public/register" -> 1;
            case "/registration/public/participant-lookup" -> lookupLimit;
            default -> 0;
        };
        if (limit > 0) {
            final long retry = actionRetryAfter(request.getRemoteAddr() + ":" + path, limit);
            if (retry > 0) {
                response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(retry));
                response.sendError(HttpStatus.TOO_MANY_REQUESTS.value());
                return;
            }
        }
        final byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
        if (body.length > MAX_BODY_BYTES) {
            response.sendError(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
            return;
        }
        chain.doFilter(new BufferedRequest(request, body), response);
    }

    private synchronized long actionRetryAfter(String key, int limit) {
        final long now = System.currentTimeMillis();
        actions.values().forEach(times -> {
            while (!times.isEmpty() && now - times.peekFirst() >= actionWindowMillis) {
                times.removeFirst();
            }
        });
        actions.values().removeIf(Deque::isEmpty);
        Deque<Long> times = actions.get(key);
        if (times == null) {
            if (actions.size() >= MAX_CLIENTS) {
                return actionWindowMillis / MILLIS_PER_SECOND;
            }
            times = new ArrayDeque<>();
            actions.put(key, times);
        }
        if (times.size() >= limit) {
            return Math.max(1, (actionWindowMillis - (now - times.peekFirst()) + MILLIS_PER_SECOND - 1) / MILLIS_PER_SECOND);
        }
        times.addLast(now);
        return 0;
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
