# WebSocket load tests

Reproducible load scenario for
[#1039](https://github.com/softwaremagico/KendoTournamentManager/issues/1039).
It measures how fast a fight update broadcast by the backend reaches the
sessions of several shiaijos when they are scoring at the same time.

## What the harness does

[`WebSocketLoadTest`](../kendo-tournament-rest/src/test/java/com/softwaremagico/kt/websockets/WebSocketLoadTest.java)
starts the real Spring Boot application on a random port and creates:

- one STOMP subscriber per shiaijo, subscribed to the tenant's `fights` topic;
- the same number of spectator subscribers, to exercise broker fan-out;
- one publisher thread per shiaijo. Each publisher calls the same
  `WebSocketController.fightUpdated(...)` entry point used by the REST layer.

For each round all shiaijo publishers are released by a `CyclicBarrier`, so the
broadcasts overlap. The reported latency is the time between the broadcast call
and the matching `FightDTO` frame arriving at that shiaijo's session.

The scenario runs with **2, 8 and 16 simultaneous shiaijos** and reports:

- p50, p95, p99 and maximum propagation latency;
- lost messages (frames that never arrived within 20 seconds);
- process CPU usage during the run;
- peak JVM heap;
- total duration.

It also fails the build if any message is lost, so a regression turns the run
red instead of only changing the numbers.

## Single command

From the repository root:

```bash
bash ./backend/loadtest/run-loadtest.sh
```

The command builds the backend modules, runs the `loadtest` Maven profile and
prints the generated report. The report is also available at:

```text
backend/kendo-tournament-rest/target/loadtest/websocket-load-report.md
```

To run it directly with Maven (after the backend modules are installed):

```bash
cd backend
mvn -pl kendo-tournament-rest -Ploadtest test
```

## Interpreting the results

The current JVM and the load clients share the same machine and process. The CPU
and heap numbers therefore include the test driver; use them to compare runs on
the same host, not as an absolute production capacity figure. Propagation
latency and lost messages are measured end to end through the real WebSocket
broker, so they are directly comparable between runs.

The latest baseline and the identified bottleneck are documented in
[`RESULTS.md`](RESULTS.md).

## Reproducing a run

- Use the same Java version (the project targets Java 25) and a machine with at
  least 4 available cores.
- Keep the host otherwise idle; the scenario is short and sensitive to external
  CPU contention.
- Do not reduce `MESSAGE_TIMEOUT_SECONDS` without also observing the p99 of a
  healthy run.
- The test uses an in-memory H2 database and a temporary administrator, so it
  never touches the production or local development database.
