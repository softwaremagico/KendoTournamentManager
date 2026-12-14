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

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.testng.annotations.Test;

import static org.testng.Assert.assertEquals;

@Test(groups = "webSocketMetrics")
public class WebSocketMetricsTest {

    private static Message<byte[]> sessionMessage(String sessionId) {
        return MessageBuilder.withPayload(new byte[0])
                .setHeader(SimpMessageHeaderAccessor.SESSION_ID_HEADER, sessionId)
                .build();
    }

    @Test
    public void activeSessionsGaugeTracksConnectionsAndDisconnections() {
        final SimpleMeterRegistry registry = new SimpleMeterRegistry();
        final WebSocketMetrics metrics = new WebSocketMetrics(registry);

        metrics.onConnected(new SessionConnectedEvent(this, sessionMessage("session-a")));
        metrics.onConnected(new SessionConnectedEvent(this, sessionMessage("session-b")));
        assertEquals(registry.get(WebSocketMetrics.ACTIVE_SESSIONS_METRIC).gauge().value(), 2.0);

        metrics.onDisconnect(new SessionDisconnectEvent(this, sessionMessage("session-a"),
                "session-a", CloseStatus.NORMAL));
        assertEquals(registry.get(WebSocketMetrics.ACTIVE_SESSIONS_METRIC).gauge().value(), 1.0);
    }

    @Test
    public void unknownDisconnectionDoesNotChangeTheGauge() {
        final SimpleMeterRegistry registry = new SimpleMeterRegistry();
        final WebSocketMetrics metrics = new WebSocketMetrics(registry);

        metrics.onDisconnect(new SessionDisconnectEvent(this, sessionMessage("missing"),
                "missing", CloseStatus.NORMAL));

        assertEquals(registry.get(WebSocketMetrics.ACTIVE_SESSIONS_METRIC).gauge().value(), 0.0);
    }

    @Test
    public void messageCounterRecordsEveryBroadcast() {
        final SimpleMeterRegistry registry = new SimpleMeterRegistry();
        final WebSocketMetrics metrics = new WebSocketMetrics(registry);

        metrics.messageSent();
        metrics.messageSent();

        assertEquals(registry.get(WebSocketMetrics.MESSAGES_SENT_METRIC).counter().count(), 2.0);
    }
}
