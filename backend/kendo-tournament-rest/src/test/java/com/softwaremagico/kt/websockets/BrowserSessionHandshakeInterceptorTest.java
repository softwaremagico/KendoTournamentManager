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

import com.softwaremagico.kt.rest.security.BrowserSessionCookie;
import jakarta.servlet.http.Cookie;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.socket.WebSocketHandler;
import org.testng.annotations.Test;

import java.util.HashMap;
import java.util.Map;

import static org.mockito.Mockito.mock;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;

@Test(groups = "websockets")
public class BrowserSessionHandshakeInterceptorTest {
    private final BrowserSessionHandshakeInterceptor interceptor = new BrowserSessionHandshakeInterceptor();

    @Test
    public void copiesSessionCookieIntoStompAttributes() {
        final MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie(BrowserSessionCookie.NAME, "session-token"));
        final Map<String, Object> attributes = new HashMap<>();

        interceptor.beforeHandshake(new ServletServerHttpRequest(request), mock(ServerHttpResponse.class),
                mock(WebSocketHandler.class), attributes);

        assertEquals(attributes.get(BrowserSessionHandshakeInterceptor.TOKEN_ATTRIBUTE), "session-token");
    }

    @Test
    public void keepsAttributesEmptyWithoutSessionCookie() {
        final Map<String, Object> attributes = new HashMap<>();

        interceptor.beforeHandshake(new ServletServerHttpRequest(new MockHttpServletRequest()),
                mock(ServerHttpResponse.class), mock(WebSocketHandler.class), attributes);

        assertFalse(attributes.containsKey(BrowserSessionHandshakeInterceptor.TOKEN_ATTRIBUTE));
    }
}
