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

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.testng.Assert;
import org.testng.annotations.Test;

import jakarta.servlet.ServletInputStream;
import java.nio.charset.StandardCharsets;

@Test(groups = "registrationPublic")
public class PublicRegistrationLimitFilterTest {
    @Test
    public void limitsLookupsAndRegistrationsSeparatelyPerIp() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        Assert.assertEquals(action(filter, "/registration/public/register", "127.0.0.1").getStatus(), 200);
        Assert.assertEquals(action(filter, "/registration/public/register", "127.0.0.1").getStatus(), 429);
        for (int i = 0; i < 5; i++) {
            Assert.assertEquals(action(filter, "/registration/public/participant-lookup", "127.0.0.1").getStatus(), 200);
        }
        Assert.assertEquals(action(filter, "/registration/public/participant-lookup", "127.0.0.1").getStatus(), 429);
        Assert.assertEquals(action(filter, "/registration/public/participant-lookup", "127.0.0.2").getStatus(), 200);
    }

    private MockHttpServletResponse action(PublicRegistrationLimitFilter filter, String path, String address) throws Exception {
        final MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.setRemoteAddr(address);
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    public void limitsRequestsByRemoteAddress() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        for (int i = 0; i < 30; i++) {
            final MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request("GET"), response, new MockFilterChain());
            Assert.assertEquals(response.getStatus(), HttpStatus.OK.value());
        }
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request("GET"), response, new MockFilterChain());
        Assert.assertEquals(response.getStatus(), HttpStatus.TOO_MANY_REQUESTS.value());
        Assert.assertTrue(Long.parseLong(response.getHeader(HttpHeaders.RETRY_AFTER)) > 0);
        Assert.assertEquals(response.getHeader(HttpHeaders.CACHE_CONTROL), "no-store");
    }

    @Test
    public void validatesAndAppliesConfiguredLimit() throws Exception {
        Assert.expectThrows(IllegalArgumentException.class, () -> new PublicRegistrationLimitFilter(0));
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter(1);
        filter.doFilter(request("GET"), new MockHttpServletResponse(), new MockFilterChain());
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request("GET"), response, new MockFilterChain());
        Assert.assertEquals(response.getStatus(), HttpStatus.TOO_MANY_REQUESTS.value());
    }

    @Test
    public void rejectsOversizedBodyAndInvitation() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        final MockHttpServletRequest body = request("POST");
        body.setContent(new byte[16 * 1024 + 1]);
        final MockHttpServletResponse bodyResponse = new MockHttpServletResponse();
        filter.doFilter(body, bodyResponse, new MockFilterChain());
        Assert.assertEquals(bodyResponse.getStatus(), HttpStatus.PAYLOAD_TOO_LARGE.value());
        final MockHttpServletRequest header = request("GET");
        header.addHeader("X-Registration-Invitation", "x".repeat(4097));
        final MockHttpServletResponse headerResponse = new MockHttpServletResponse();
        filter.doFilter(header, headerResponse, new MockFilterChain());
        Assert.assertEquals(headerResponse.getStatus(), HttpStatus.REQUEST_HEADER_FIELDS_TOO_LARGE.value());
    }

    @Test
    public void preservesAcceptedRequestBody() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        final MockHttpServletRequest request = request("POST");
        final byte[] body = "{\"name\":\"Ada\"}".getBytes(StandardCharsets.UTF_8);
        request.setContent(body);
        final MockFilterChain chain = new MockFilterChain();
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, chain);
        Assert.assertEquals(response.getStatus(), HttpStatus.OK.value());
        final ServletInputStream input = chain.getRequest().getInputStream();
        Assert.assertTrue(input.isReady());
        Assert.assertFalse(input.isFinished());
        Assert.assertEquals(input.readAllBytes(), body);
        Assert.assertTrue(input.isFinished());
        Assert.expectThrows(UnsupportedOperationException.class, () -> input.setReadListener(null));
    }

    @Test
    public void ignoresForwardedAddressWhenApplyingTheLimit() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        for (int i = 0; i < 30; i++) {
            final MockHttpServletRequest request = request("GET");
            request.addHeader("X-Forwarded-For", "192.0.2." + i);
            filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        }
        final MockHttpServletRequest request = request("GET");
        request.addHeader("X-Forwarded-For", "198.51.100.1");
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        Assert.assertEquals(response.getStatus(), HttpStatus.TOO_MANY_REQUESTS.value());
        final MockHttpServletRequest other = request("GET");
        other.setRemoteAddr("127.0.0.2");
        final MockHttpServletResponse otherResponse = new MockHttpServletResponse();
        filter.doFilter(other, otherResponse, new MockFilterChain());
        Assert.assertEquals(otherResponse.getStatus(), HttpStatus.OK.value());
    }

    @Test
    public void rejectsOversizedHeadersAndIgnoresUnrelatedPaths() throws Exception {
        final PublicRegistrationLimitFilter filter = new PublicRegistrationLimitFilter();
        final MockHttpServletRequest request = request("GET");
        request.addHeader("X-Large", "x".repeat(17 * 1024));
        final MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        Assert.assertEquals(response.getStatus(), HttpStatus.REQUEST_HEADER_FIELDS_TOO_LARGE.value());
        final MockHttpServletRequest other = new MockHttpServletRequest("GET", "/other");
        final MockHttpServletResponse otherResponse = new MockHttpServletResponse();
        filter.doFilter(other, otherResponse, new MockFilterChain());
        Assert.assertEquals(otherResponse.getStatus(), HttpStatus.OK.value());
    }

    private MockHttpServletRequest request(String method) {
        final MockHttpServletRequest request = new MockHttpServletRequest(method, "/registration/public/configuration");
        request.setRemoteAddr("127.0.0.1");
        return request;
    }
}
