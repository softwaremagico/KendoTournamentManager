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

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.softwaremagico.kt.core.controller.models.FightDTO;
import com.softwaremagico.kt.persistence.entities.AuthenticatedUser;
import com.softwaremagico.kt.persistence.entities.IAuthenticatedUser;
import com.softwaremagico.kt.rest.controllers.AuthenticatedUserController;
import com.softwaremagico.kt.rest.security.JwtTokenUtil;
import com.softwaremagico.kt.websockets.models.MessageContent;
import com.sun.management.OperatingSystemMXBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.JacksonJsonMessageConverter;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.testng.AbstractTestNGSpringContextTests;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.io.IOException;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.reflect.Type;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.testng.Assert.assertTrue;

/**
 * Reproducible WebSocket load scenario for #1039.
 * <p>
 * Each simulated <em>shiaijo</em> is a real STOMP subscriber plus a publisher
 * that broadcasts fight updates the same way the REST layer does. Every size
 * (2, 8 and 16 simultaneous shiaijos) also adds the same number of spectator
 * sessions, so the test measures the broker fan-out and not only a single
 * client.
 * <p>
 * The latency is the time between the broadcast call and the matching frame
 * arriving at that shiaijo's session. The report is written to
 * {@code target/loadtest/websocket-load-report.md} and printed to the console.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Test(groups = "webSocketLoadTest")
public class WebSocketLoadTest extends AbstractTestNGSpringContextTests {

    private static final String USER_NAME = "loadtest.user";
    private static final String USER_PASSWORD = "password";
    private static final String[] USER_ROLES = {"admin", "viewer"};
    private static final int ROUNDS = 5;
    private static final int WARMUP_ROUNDS = 1;
    private static final int[] SHIAIJO_SIZES = {2, 8, 16};
    private static final long MESSAGE_TIMEOUT_SECONDS = 20;
    private static final long SETTLE_MILLIS = 1000;
    private static final String REPORT_DIRECTORY = "target/loadtest";

    @LocalServerPort
    private Integer port;

    @Autowired
    private AuthenticatedUserController authenticatedUserController;

    @Autowired
    private JwtTokenUtil jwtTokenUtil;

    @Autowired
    private WebSocketController webSocketController;

    @Autowired
    private ObjectMapper objectMapper;

    private AuthenticatedUser authenticatedUser;

    private StompHeaders headers;

    private String topic;

    private final List<String> reportRows = Collections.synchronizedList(new ArrayList<>());

    private record Subscriber(StompSession session, Map<Integer, Long> arrivals, AtomicLong received,
                              AtomicLong allReceived, AtomicLong parseErrors) {
    }

    private record ScenarioResult(int shiaijos, int subscribers, int messages, long[] latenciesNanos,
                                  long missing, long fanoutDrift, double cpuPercent, double peakHeapMb,
                                  long durationMillis) {
    }

    @BeforeClass
    public void createLoadUser() {
        authenticatedUser = authenticatedUserController.createUser(null, USER_NAME, "Load", "Test",
                USER_PASSWORD, USER_ROLES);
        headers = new StompHeaders();
        headers.add("JWT-Token", jwtTokenUtil.generateAccessToken((IAuthenticatedUser) authenticatedUser, "127.0.0.1"));
        topic = WebSocketConfiguration.SOCKET_SEND_PREFIX + "/tenant/" + authenticatedUser.getTenantId()
                + WebSocketController.FIGHTS_MAPPING;
    }

    @AfterClass
    public void deleteLoadUser() {
        if (authenticatedUser != null) {
            authenticatedUserController.delete(authenticatedUser);
        }
    }

    @Test
    public void runAllScenarioSizes() throws Exception {
        final List<ScenarioResult> results = new ArrayList<>();
        for (int shiaijos : SHIAIJO_SIZES) {
            results.add(runScenario(shiaijos));
        }
        writeReport(results);
        assertTrue(results.stream().allMatch(result -> result.missing() == 0),
                "The WebSocket broker lost messages during the load scenario");
    }

    private ScenarioResult runScenario(int shiaijos) throws Exception {
        final int subscribersPerKind = shiaijos;
        final List<Subscriber> fightingSessions = new ArrayList<>();
        final List<Subscriber> spectators = new ArrayList<>();
        final WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new JacksonJsonMessageConverter());
        try {
            for (int shiaijo = 0; shiaijo < subscribersPerKind; shiaijo++) {
                fightingSessions.add(connect(stompClient, shiaijo));
            }
            for (int spectator = 0; spectator < subscribersPerKind; spectator++) {
                spectators.add(connect(stompClient, null));
            }
            // SUBSCRIBE frames are asynchronous; give the broker time to register
            // all destinations before the first measured broadcast.
            Thread.sleep(SETTLE_MILLIS);
            warmUp(fightingSessions, spectators);

            final long[] latencies = new long[shiaijos * ROUNDS];
            final AtomicLong errors = new AtomicLong();

            final MemoryMXBean memory = ManagementFactory.getMemoryMXBean();
            final OperatingSystemMXBean os = ManagementFactory.getOperatingSystemMXBean() instanceof OperatingSystemMXBean bean
                    ? bean : null;
            final long cpuStart = os == null ? -1 : os.getProcessCpuTime();
            final long wallStart = System.nanoTime();
            final AtomicLong peakHeap = new AtomicLong(memory.getHeapMemoryUsage().getUsed());
            final ScheduledExecutorService sampler = Executors.newSingleThreadScheduledExecutor();
            sampler.scheduleAtFixedRate(() -> peakHeap.accumulateAndGet(memory.getHeapMemoryUsage().getUsed(),
                    Math::max), 0, 20, TimeUnit.MILLISECONDS);

            final ExecutorService publishers = Executors.newFixedThreadPool(shiaijos);
            final CyclicBarrier barrier = new CyclicBarrier(shiaijos);
            final List<Future<?>> futures = new ArrayList<>();
            try {
                for (int shiaijo = 0; shiaijo < shiaijos; shiaijo++) {
                    final int currentShiaijo = shiaijo;
                    futures.add(publishers.submit(() -> {
                        publish(currentShiaijo, barrier, fightingSessions, latencies, errors);
                        return null;
                    }));
                }
                for (Future<?> future : futures) {
                    future.get(MESSAGE_TIMEOUT_SECONDS * (ROUNDS + 2), TimeUnit.SECONDS);
                }
            } finally {
                publishers.shutdownNow();
                sampler.shutdownNow();
            }

            final long expectedSpectatorMessages = (long) shiaijos * ROUNDS;
            // Publishers only wait for their own shiaijo session. Give the
            // spectator sessions the same bounded window before measuring the
            // fan-out, otherwise an in-flight last frame is counted as drift.
            awaitSpectators(spectators, expectedSpectatorMessages);
            final long wallEnd = System.nanoTime();
            final long cpuEnd = os == null ? -1 : os.getProcessCpuTime();
            final long durationMillis = TimeUnit.NANOSECONDS.toMillis(wallEnd - wallStart);
            final double cpuPercent = cpuStart < 0 || cpuEnd < 0 ? -1
                    : (cpuEnd - cpuStart) * 100.0 / ((wallEnd - wallStart)
                    * (double) Runtime.getRuntime().availableProcessors());
            final long extraReceives = spectators.stream()
                    .mapToLong(subscriber -> Math.abs(subscriber.received().get() - expectedSpectatorMessages))
                    .sum();
            final long parseErrors = spectators.stream().mapToLong(subscriber -> subscriber.parseErrors().get()).sum();
            final long[] measuredLatencies = Arrays.stream(latencies).filter(value -> value > 0).sorted().toArray();

            return new ScenarioResult(shiaijos, shiaijos * 2, shiaijos * ROUNDS, measuredLatencies,
                    errors.get() + parseErrors, extraReceives, cpuPercent,
                    peakHeap.get() / (1024.0 * 1024.0), durationMillis);
        } finally {
            fightingSessions.forEach(subscriber -> subscriber.session().disconnect());
            spectators.forEach(subscriber -> subscriber.session().disconnect());
            stompClient.stop();
        }
    }

    private void publish(int shiaijo, CyclicBarrier barrier, List<Subscriber> fightingSessions,
                         long[] latencies, AtomicLong errors) throws Exception {
        final Subscriber subscriber = fightingSessions.get(shiaijo);
        for (int round = 0; round < ROUNDS; round++) {
            barrier.await(MESSAGE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            final int messageId = (shiaijo + 1) * 100_000 + round;
            final FightDTO fight = new FightDTO();
            fight.setId(messageId);
            fight.setShiaijo(shiaijo);
            final long start = System.nanoTime();
            webSocketController.fightUpdated(fight, "loadtest", null);
            final Long received = awaitArrival(subscriber, messageId);
            if (received == null) {
                errors.incrementAndGet();
            } else {
                latencies[shiaijo * ROUNDS + round] = received - start;
            }
        }
    }

    private void awaitSpectators(List<Subscriber> spectators, long expectedMessages) throws InterruptedException {
        final long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(MESSAGE_TIMEOUT_SECONDS);
        for (Subscriber spectator : spectators) {
            while (spectator.received().get() < expectedMessages && System.nanoTime() < deadline) {
                Thread.sleep(1);
            }
        }
    }

    private Long awaitArrival(Subscriber subscriber, int messageId) throws InterruptedException {
        final long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(MESSAGE_TIMEOUT_SECONDS);
        while (System.nanoTime() < deadline) {
            final Long received = subscriber.arrivals().remove(messageId);
            if (received != null) {
                return received;
            }
            Thread.sleep(1);
        }
        return null;
    }

    private void warmUp(List<Subscriber> fightingSessions, List<Subscriber> spectators)
            throws InterruptedException {
        final List<Subscriber> allSubscribers = new ArrayList<>(fightingSessions);
        allSubscribers.addAll(spectators);
        for (int round = 0; round < 2; round++) {
            final FightDTO fight = new FightDTO();
            fight.setId(-100 - round);
            fight.setShiaijo(0);
            webSocketController.fightUpdated(fight, "loadtest", null);
            final long expectedWarmUps = round + 1L;
            for (Subscriber subscriber : allSubscribers) {
                final long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(MESSAGE_TIMEOUT_SECONDS);
                while (subscriber.allReceived().get() < expectedWarmUps && System.nanoTime() < deadline) {
                    Thread.sleep(1);
                }
                assertTrue(subscriber.allReceived().get() >= expectedWarmUps,
                        "A subscriber did not receive the warm-up frame");
            }
        }
        allSubscribers.forEach(subscriber -> {
            subscriber.arrivals().clear();
            subscriber.received().set(0);
            subscriber.allReceived().set(0);
            subscriber.parseErrors().set(0);
        });
    }

    private Subscriber connect(WebSocketStompClient stompClient, Integer shiaijo) throws Exception {
        final Map<Integer, Long> arrivals = new ConcurrentHashMap<>();
        final AtomicLong received = new AtomicLong();
        final AtomicLong allReceived = new AtomicLong();
        final AtomicLong parseErrors = new AtomicLong();
        final StompSessionHandlerAdapter handler = new StompSessionHandlerAdapter() {
            @Override
            public void handleException(StompSession session, org.springframework.messaging.simp.stomp.StompCommand command,
                                        StompHeaders headers, byte[] payload, Throwable exception) {
                parseErrors.incrementAndGet();
            }

            @Override
            public Type getPayloadType(StompHeaders headers) {
                return MessageContent.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                allReceived.incrementAndGet();
                try {
                    final MessageContent message = (MessageContent) payload;
                    final FightDTO fight = objectMapper.readValue(message.getPayload(), FightDTO.class);
                    final boolean measuredMessage = fight.getId() != null && fight.getId() >= 100_000;
                    if (shiaijo != null) {
                        if (fight.getShiaijo() != null && fight.getShiaijo().equals(shiaijo)) {
                            arrivals.put(fight.getId(), System.nanoTime());
                        }
                    } else if (measuredMessage) {
                        received.incrementAndGet();
                    }
                } catch (JacksonException ex) {
                    parseErrors.incrementAndGet();
                }
            }
        };
        final StompSession session = stompClient
                .connectAsync(getWebSocketUrl(), new WebSocketHttpHeaders(), headers, handler)
                .get(MESSAGE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        session.subscribe(topic, handler);
        return new Subscriber(session, arrivals, received, allReceived, parseErrors);
    }

    private String getWebSocketUrl() {
        return String.format(Locale.ROOT, "ws://127.0.0.1:%d/kendo-tournament-backend/%s",
                port, WebSocketConfiguration.SOCKETS_STOMP_URL);
    }

    private void writeReport(List<ScenarioResult> results) {
        final StringBuilder markdown = new StringBuilder();
        markdown.append("# WebSocket load report\n\n");
        markdown.append("Generated by `WebSocketLoadTest` on ")
                .append(LocalDateTime.now().withNano(0)).append(".\n\n");
        markdown.append("| Shiaijos | Subscribers | Messages | p50 (ms) | p95 (ms) | p99 (ms) | "
                + "Max (ms) | Lost | Fan-out drift | CPU (%) | Peak heap (MB) | Duration (ms) |\n");
        markdown.append("|----------|-------------|----------|----------|----------|----------|"
                + "---------|------|---------------|---------|----------------|---------------|\n");
        results.forEach(result -> {
            markdown.append(String.format(Locale.ROOT,
                    "| %d | %d | %d | %.3f | %.3f | %.3f | %.3f | %d | %d | %.2f | %.1f | %d |%n",
                    result.shiaijos(), result.subscribers(), result.messages(),
                    millis(percentile(result.latenciesNanos(), 50)),
                    millis(percentile(result.latenciesNanos(), 95)),
                    millis(percentile(result.latenciesNanos(), 99)),
                    millis(result.latenciesNanos().length == 0 ? 0 : result.latenciesNanos()[result.latenciesNanos().length - 1]),
                    result.missing(), result.fanoutDrift(), result.cpuPercent(), result.peakHeapMb(),
                    result.durationMillis()));
        });
        markdown.append("\nEach shiaijo has one publisher and one subscriber; every size adds the same ")
                .append("number of spectator sessions to exercise broker fan-out.\n");
        try {
            final Path directory = Path.of(REPORT_DIRECTORY);
            Files.createDirectories(directory);
            Files.writeString(directory.resolve("websocket-load-report.md"), markdown.toString());
        } catch (IOException ex) {
            throw new IllegalStateException("Cannot write the WebSocket load report", ex);
        }
        System.out.print(markdown);
    }

    private static long percentile(long[] values, int percentile) {
        if (values.length == 0) {
            return 0;
        }
        final int index = Math.min(values.length - 1, (int) Math.ceil(percentile / 100.0 * values.length) - 1);
        return values[Math.max(0, index)];
    }

    private static double millis(long nanos) {
        return nanos / 1_000_000.0;
    }
}
