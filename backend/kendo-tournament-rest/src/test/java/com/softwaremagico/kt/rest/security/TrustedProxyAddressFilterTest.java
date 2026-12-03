package com.softwaremagico.kt.rest.security;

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
