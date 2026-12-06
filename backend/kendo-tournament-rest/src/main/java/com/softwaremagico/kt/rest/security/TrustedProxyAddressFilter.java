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
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.Enumeration;

/**
 * Accepts the last forwarded address only from an explicitly trusted proxy.
 * The proxy must discard untrusted incoming forwarding headers.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TrustedProxyAddressFilter extends OncePerRequestFilter {
    private final String trustedProxyHost;

    @Autowired
    public TrustedProxyAddressFilter(@Value("${security.trusted-proxy-host:}") String trustedProxyHost,
                                     @Value("${server.forward-headers-strategy:none}") String forwardedStrategy) {
        this.trustedProxyHost = trustedProxyHost == null ? "" : trustedProxyHost.trim();
        if (!this.trustedProxyHost.isEmpty() && !"none".equalsIgnoreCase(forwardedStrategy)) {
            throw new IllegalArgumentException("Trusted proxy filtering requires server.forward-headers-strategy=none.");
        }
    }

    TrustedProxyAddressFilter(String trustedProxyHost) {
        this(trustedProxyHost, "none");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        final String client = resolveClientAddress(request);
        if (client == null) {
            chain.doFilter(request, response);
            return;
        }
        chain.doFilter(new HttpServletRequestWrapper(request) {
            @Override
            public String getRemoteAddr() {
                return client;
            }
        }, response);
    }

    private String resolveClientAddress(HttpServletRequest request) {
        if (trustedProxyHost.isEmpty() || !isTrustedPeer(request.getRemoteAddr())) {
            return null;
        }
        final Enumeration<String> headers = request.getHeaders("X-Forwarded-For");
        String last = null;
        while (headers != null && headers.hasMoreElements()) {
            last = headers.nextElement();
        }
        if (last == null) {
            return null;
        }
        final String address = last.substring(last.lastIndexOf(',') + 1).trim();
        if (address.isEmpty() || !address.matches("[0-9a-fA-F:.]+")) {
            return null;
        }
        try {
            return InetAddress.getByName(address).getHostAddress();
        } catch (UnknownHostException ignored) {
            return null;
        }
    }

    private boolean isTrustedPeer(String remoteAddress) {
        if (remoteAddress == null || !remoteAddress.matches("[0-9a-fA-F:.]+")) {
            return false;
        }
        try {
            final InetAddress peer = InetAddress.getByName(remoteAddress);
            return Arrays.asList(InetAddress.getAllByName(trustedProxyHost)).contains(peer);
        } catch (UnknownHostException ignored) {
            return false;
        }
    }
}
