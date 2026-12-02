package com.softwaremagico.kt.rest.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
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
    private final Map<String, Window> clients = new HashMap<>();

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(request.getContextPath() + "/registration/public/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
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
        clients.entrySet().removeIf(entry -> now - entry.getValue().start() >= WINDOW_MILLIS);
        Window window = clients.get(client);
        if (window == null) {
            if (clients.size() >= MAX_CLIENTS) {
                return WINDOW_MILLIS / MILLIS_PER_SECOND;
            }
            window = new Window(now, 0);
        }
        if (window.count() >= MAX_REQUESTS) {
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
