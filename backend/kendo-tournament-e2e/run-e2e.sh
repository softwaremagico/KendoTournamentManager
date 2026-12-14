#!/usr/bin/env bash
set -euo pipefail

module_directory="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
backend_directory="$(cd "${module_directory}/.." && pwd)"
workspace_directory="$(cd "${backend_directory}/.." && pwd)"
project_name="kendo-tournament-e2e-$RANDOM"
e2e_username="${E2E_USERNAME:-e2e-admin@test.local}"
e2e_password="${E2E_PASSWORD:-E2e-password-123}"
e2e_tests="${E2E_TESTS:-}"
e2e_enable_tenancy="${E2E_ENABLE_TENANCY:-true}"
e2e_headless="${E2E_HEADLESS:-true}"

stop_previous_environments() {
  local previous_project
  while IFS= read -r previous_project; do
    [[ -z "${previous_project}" ]] && continue
    docker compose --project-name "${previous_project}" --file "${module_directory}/docker-compose.e2e.yml" \
      down --volumes --remove-orphans
  done < <(docker compose ls --all --format json | jq -r '.[].Name' | grep '^kendo-tournament-e2e-' || true)
}

case "${1:-}" in
  --headed)
    e2e_headless=false
    ;;
  --stop)
    stop_previous_environments
    exit 0
    ;;
  '')
    ;;
  *)
    printf 'Usage: %s [--headed|--stop]\n' "${BASH_SOURCE[0]}" >&2
    exit 2
    ;;
esac

cleanup() {
  if [[ "${E2E_KEEP_ENVIRONMENT:-false}" == "true" ]]; then
    return
  fi
  docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" down --volumes --remove-orphans
}
trap cleanup EXIT

for port in 14200 18080; do
  if [[ -z "$(ss -ltnH "sport = :${port}")" ]]; then
    continue
  fi
  printf 'Port %s is already in use. Stop the previous E2E environment before starting a new one.\n' "${port}" >&2
  exit 1
done

cd "${backend_directory}"
mvn --projects kendo-tournament-rest --also-make package -DskipTests -Dgpg.skip=true
npm --prefix "${workspace_directory}/frontend" run build

docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" up --detach --wait
for port in 14200 18080; do
  if [[ -z "$(ss -ltnH "sport = :${port}")" ]]; then
    printf 'Port %s is not available after docker compose up.\n' "${port}" >&2
    exit 1
  fi
done

# Wait for MySQL to be ready (the client lives inside the container, not on the host)
e2e_db_ready=false
for attempt in $(seq 1 90); do
  if docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" \
    exec -T database mysqladmin ping -h localhost -pkendo_e2e_root_password >/dev/null 2>&1; then
    e2e_db_ready=true
    break
  fi
  if [[ "${attempt}" -eq 90 ]]; then
    printf 'MySQL did not become ready within 180 seconds.\n' >&2
    docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" logs >&2
    exit 1
  fi
  sleep 2
done

printf 'MySQL ready.\n'

# Wait for backend health check with extended timeout
e2e_backend_ready=false
for attempt in $(seq 1 120); do
  if curl --silent --show-error --fail --max-time 5 "http://localhost:18080/kendo-tournament-backend/actuator/health/readiness" >/dev/null 2>&1; then
    e2e_backend_ready=true
    break
  fi
  if [[ "${attempt}" -eq 120 ]]; then
    printf 'Backend did not become ready within 300 seconds.\n' >&2
    docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" logs >&2
    exit 1
  fi
  sleep 2
done

# Wait for frontend with extended timeout  
e2e_frontend_ready=false
for attempt in $(seq 1 120); do
  if curl --silent --show-error --fail --max-time 5 "http://localhost:14200/" >/dev/null 2>&1; then
    # Also check if the login page is accessible
    if curl --silent --show-error --fail --max-time 3 "http://localhost:14200/#/login" >/dev/null 2>&1; then
      e2e_frontend_ready=true
      break
    fi
  fi
  if [[ "${attempt}" -eq 120 ]]; then
    printf 'Frontend did not become ready within 300 seconds.\n' >&2
    docker compose --project-name "${project_name}" --file "${module_directory}/docker-compose.e2e.yml" logs >&2
    exit 1
  fi
  sleep 2
done

printf 'Backend and Frontend ready.\n'

maven_arguments=(--projects kendo-tournament-e2e test
  -DskipE2E=false
  -Dselenium.base-url=http://localhost:14200
  -Dselenium.headless="${e2e_headless}"
  -Dselenium.username="${e2e_username}"
  -Dselenium.password="${e2e_password}"
  -Dgpg.skip=true)
if [[ -n "${e2e_tests}" ]]; then
  maven_arguments+=("-Dtest=${e2e_tests}")
fi
mvn "${maven_arguments[@]}"
