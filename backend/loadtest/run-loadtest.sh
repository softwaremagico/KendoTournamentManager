#!/usr/bin/env bash
set -euo pipefail

# Runs the WebSocket load harness for issue #1039.
#
# The command produces a Markdown report with p50/p95/p99 propagation latency,
# lost messages, CPU usage and peak heap for 2, 8 and 16 simultaneous shiaijos.
# It uses the regular Maven test environment (H2 + random port), so no external
# database or Docker daemon is required.
#
# Usage:
#   bash ./backend/loadtest/run-loadtest.sh
#
# The report is written to:
#   backend/kendo-tournament-rest/target/loadtest/websocket-load-report.md

backend_directory="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${backend_directory}"

printf 'Building the backend modules required by the load test...\n'
mvn --projects kendo-tournament-rest --also-make install -DskipTests -Dgpg.skip=true

printf 'Running the WebSocket load scenarios (2, 8 and 16 shiaijos)...\n'
mvn --projects kendo-tournament-rest -Ploadtest test

report="${backend_directory}/kendo-tournament-rest/target/loadtest/websocket-load-report.md"
if [[ -f "${report}" ]]; then
  printf '\nReport written to %s\n\n' "${report}"
  cat "${report}"
else
  printf 'The load test finished without generating the report.\n' >&2
  exit 1
fi
