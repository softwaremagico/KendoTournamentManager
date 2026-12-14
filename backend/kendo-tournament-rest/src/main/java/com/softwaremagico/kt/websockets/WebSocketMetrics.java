package com.softwaremagico.kt.websockets;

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

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Exposes the WebSocket activity through Micrometer so live deployments can
 * watch connected clients and broadcast throughput from Prometheus.
 */
@Component
public class WebSocketMetrics {

    static final String ACTIVE_SESSIONS_METRIC = "kendo.websockets.sessions.active";
    static final String MESSAGES_SENT_METRIC = "kendo.websockets.messages.sent";

    private final Set<String> sessions = ConcurrentHashMap.newKeySet();
    private final Counter messagesSent;

    public WebSocketMetrics(MeterRegistry meterRegistry) {
        Gauge.builder(ACTIVE_SESSIONS_METRIC, sessions, Set::size)
                .description("Number of active STOMP WebSocket sessions")
                .register(meterRegistry);
        this.messagesSent = Counter.builder(MESSAGES_SENT_METRIC)
                .description("Number of WebSocket messages broadcast by the server")
                .register(meterRegistry);
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        final String sessionId = SimpMessageHeaderAccessor.getSessionId(event.getMessage().getHeaders());
        if (sessionId != null) {
            sessions.add(sessionId);
        }
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        sessions.remove(event.getSessionId());
    }

    public void messageSent() {
        messagesSent.increment();
    }
}
