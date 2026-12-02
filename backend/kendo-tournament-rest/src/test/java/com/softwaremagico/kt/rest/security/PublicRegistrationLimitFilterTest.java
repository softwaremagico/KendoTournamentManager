package com.softwaremagico.kt.rest.security;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.testng.Assert;
import org.testng.annotations.Test;

public class PublicRegistrationLimitFilterTest {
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

    private MockHttpServletRequest request(String method) {
        final MockHttpServletRequest request = new MockHttpServletRequest(method, "/registration/public/configuration");
        request.setRemoteAddr("127.0.0.1");
        return request;
    }
}
