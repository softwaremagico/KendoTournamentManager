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

import com.softwaremagico.kt.EchoWebSocketController;
import com.softwaremagico.kt.core.providers.AuthenticatedUserProvider;
import com.softwaremagico.kt.persistence.entities.AuthenticatedUser;
import com.softwaremagico.kt.rest.controllers.AuthenticatedUserController;
import com.softwaremagico.kt.rest.security.JwtTokenUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.StringMessageConverter;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.testng.AbstractTestNGSpringContextTests;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.sockjs.client.SockJsClient;
import org.springframework.web.socket.sockjs.client.Transport;
import org.springframework.web.socket.sockjs.client.WebSocketTransport;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

@SpringBootTest(webEnvironment = RANDOM_PORT)
@Test(groups = "websockets")
@AutoConfigureMockMvc(addFilters = false)
public class BasicWebsocketsTests extends AbstractTestNGSpringContextTests {

    private static final String USER_FIRST_NAME = "Test";
    private static final String USER_LAST_NAME = "User";

    private static final String USER_NAME = USER_FIRST_NAME + "." + USER_LAST_NAME;
    private static final String USER_PASSWORD = "password";
    private static final String[] USER_ROLES = {"admin", "viewer"};

    private static final String TESTING_MESSAGE = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Vivamus iaculis leo purus, vitae finibus felis fringilla eget.";

    @LocalServerPort
    private Integer port;

    @Autowired
    private AuthenticatedUserController authenticatedUserController;

    @Autowired
    private AuthenticatedUserProvider authenticatedUserProvider;

    @Autowired
    private JwtTokenUtil jwtTokenUtil;

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    private WebSocketStompClient webSocketStompClient;

    private StompHeaders headers;

    private AuthenticatedUser authenticatedUser;


    private String getWsPath() {
        return String.format("ws://127.0.0.1:%d/kendo-tournament-backend/%s", port, WebSocketConfiguration.SOCKETS_STOMP_URL);
    }

    @BeforeClass
    public void authentication() {
        authenticatedUser = authenticatedUserController.createUser(null, USER_NAME, USER_FIRST_NAME, USER_LAST_NAME, USER_PASSWORD, USER_ROLES);

		headers = new StompHeaders();
		headers.add("JWT-Token", jwtTokenUtil.generateAccessToken(authenticatedUser, "127.0.0.1"));
    }


    @BeforeMethod
    public void setup() {
        List<Transport> transports = new ArrayList<>();
        transports.add(new WebSocketTransport(new StandardWebSocketClient()));
        SockJsClient sockJsClient = new SockJsClient(transports);

        this.webSocketStompClient = new WebSocketStompClient(sockJsClient);
        this.webSocketStompClient.setMessageConverter(new StringMessageConverter());
    }


    @Test
    public void serverBroadcastTest() throws ExecutionException, InterruptedException, TimeoutException {
        BlockingQueue<String> blockingQueue = new ArrayBlockingQueue<>(1);

        final StompSession session = webSocketStompClient.connectAsync(getWsPath(), new WebSocketHttpHeaders(), this.headers,
                new StompSessionHandlerAdapter() {
                }).get(1, TimeUnit.SECONDS);

        session.subscribe(WebSocketConfiguration.SOCKET_SEND_PREFIX + "/tenant/" + authenticatedUser.getTenantId()
                + EchoWebSocketController.ECHO_MAPPING, new StompFrameHandler() {

            @Override
            public Type getPayloadType(StompHeaders headers) {
                return String.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                blockingQueue.add((String) payload);
            }
        });

        final String destination = WebSocketConfiguration.SOCKET_SEND_PREFIX + "/tenant/" + authenticatedUser.getTenantId()
                + EchoWebSocketController.ECHO_MAPPING;
        String receivedMessage = null;
        for (int attempt = 0; attempt < 5 && receivedMessage == null; attempt++) {
            messagingTemplate.convertAndSend(destination, TESTING_MESSAGE);
            receivedMessage = blockingQueue.poll(1, TimeUnit.SECONDS);
        }
        assertThat(receivedMessage).isEqualTo(TESTING_MESSAGE);
        session.disconnect();
    }

    @Test
    public void deletedUserCannotReceiveExistingSubscription() throws Exception {
        final AuthenticatedUser user = authenticatedUserController.createUser(null, "deleted.socket.user",
                "Deleted", "User", USER_PASSWORD, USER_ROLES);
        final StompHeaders login = new StompHeaders();
        login.add("JWT-Token", jwtTokenUtil.generateAccessToken(user, "127.0.0.1"));
        final StompSession session = webSocketStompClient.connectAsync(getWsPath(), new WebSocketHttpHeaders(), login,
                new StompSessionHandlerAdapter() { }).get(1, TimeUnit.SECONDS);
        final BlockingQueue<String> received = new ArrayBlockingQueue<>(10);
        final String destination = WebSocketConfiguration.SOCKET_SEND_PREFIX + "/tenant/" + user.getTenantId()
                + EchoWebSocketController.ECHO_MAPPING;
        try {
            session.subscribe(destination, new StompFrameHandler() {
                @Override
                public Type getPayloadType(StompHeaders headers) {
                    return String.class;
                }

                @Override
                public void handleFrame(StompHeaders headers, Object payload) {
                    received.offer((String) payload);
                }
            });
            String first = null;
            for (int attempt = 0; attempt < 5 && first == null; attempt++) {
                messagingTemplate.convertAndSend(destination, TESTING_MESSAGE);
                first = received.poll(1, TimeUnit.SECONDS);
            }
            assertThat(first).isEqualTo(TESTING_MESSAGE);
            authenticatedUserProvider.delete(user);
            messagingTemplate.convertAndSend(destination, TESTING_MESSAGE);
            assertThat(received.poll(1, TimeUnit.SECONDS)).isNull();
        } finally {
            session.disconnect();
        }
    }


    @AfterClass
    public void deleteUser() {
        authenticatedUserProvider.delete(authenticatedUser);
    }

}
