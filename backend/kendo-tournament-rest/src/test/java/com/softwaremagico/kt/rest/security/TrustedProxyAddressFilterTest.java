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

import jakarta.servlet.ServletException;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.testng.annotations.Test;

import java.io.IOException;
import java.util.concurrent.atomic.AtomicReference;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertThrows;

@Test(groups = "trustedProxy")
public class TrustedProxyAddressFilterTest {
    private String address(String trustedProxy, String peer, String... forwarded) throws ServletException, IOException {
        final MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(peer);
        for (String value : forwarded) {
            request.addHeader("X-Forwarded-For", value);
        }
        final AtomicReference<String> result = new AtomicReference<>();
        new TrustedProxyAddressFilter(trustedProxy).doFilter(request, new MockHttpServletResponse(),
                (wrapped, response) -> result.set(wrapped.getRemoteAddr()));
        return result.get();
    }

    @Test
    public void trustsOnlyConfiguredPeerAndLastForwardedAddress() throws Exception {
        assertEquals(address("127.0.0.1", "127.0.0.1", "192.0.2.1, 198.51.100.1"), "198.51.100.1");
        assertEquals(address("127.0.0.1", "127.0.0.2", "198.51.100.1"), "127.0.0.2");
        assertEquals(address("", "127.0.0.1", "198.51.100.1"), "127.0.0.1");
        assertEquals(address("127.0.0.1", "127.0.0.1", "198.51.100.1", "203.0.113.8"), "203.0.113.8");
    }

    @Test
    public void rejectsInvalidAddressesAndUnresolvableProxy() throws Exception {
        assertEquals(address("127.0.0.1", "127.0.0.1", "malicious.example"), "127.0.0.1");
        assertEquals(address("127.0.0.1", "127.0.0.1", "999.999.999.999"), "127.0.0.1");
        assertEquals(address("invalid host", "127.0.0.1", "198.51.100.1"), "127.0.0.1");
        assertEquals(address("127.0.0.1", "127.0.0.1"), "127.0.0.1");
    }

    @Test
    public void rejectsConflictingForwardedHeaderStrategy() {
        assertThrows(IllegalArgumentException.class, () -> new TrustedProxyAddressFilter("proxy", "native"));
    }

    @Test
    public void registrationLimitSeparatesClientsBehindTrustedProxy() throws Exception {
        final TrustedProxyAddressFilter proxy = new TrustedProxyAddressFilter("127.0.0.1");
        final PublicRegistrationLimitFilter limit = new PublicRegistrationLimitFilter(1);
        final String[] clients = {"198.51.100.1", "198.51.100.2", "198.51.100.1"};
        for (int i = 0; i < clients.length; i++) {
            final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/registration/public/test");
            request.setRemoteAddr("127.0.0.1");
            request.addHeader("X-Forwarded-For", clients[i]);
            final MockHttpServletResponse response = new MockHttpServletResponse();
            proxy.doFilter(request, response, (wrapped, reply) ->
                    limit.doFilter(wrapped, reply, (finalRequest, finalResponse) -> { }));
            assertEquals(response.getStatus(), i == 2 ? 429 : 200);
        }
    }
}
