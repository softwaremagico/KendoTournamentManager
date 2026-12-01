#!/usr/bin/env bash
# Verifies that the MySQL 3.8.0 self-registration migration is idempotent.
# Usage: test-mysql-self-registration.sh [mysql:8.0.46] [mysql:9.7.4]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATION="${SCRIPT_DIR}/../3.8.0-self-registration-mysql.sql"
PASSWORD="ktm-migration-test"
DATABASE="ktm"

if (($# > 0)); then
  images=("$@")
else
  images=("mysql:8.0.46" "mysql:9.7.4")
fi

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

query() {
  docker exec -e MYSQL_PWD="${PASSWORD}" "${container}" mysql -uroot -N -B "$@"
}

verify_schema() {
  local columns duplicates indexes
  columns="$(query "${DATABASE}" -e "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='${DATABASE}' AND table_name='roles' AND column_name IN ('team_preference','pending_review')")"
  [[ "${columns}" == "2" ]] || die "expected both role columns, got ${columns}"
  columns="$(query "${DATABASE}" -e "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='${DATABASE}' AND table_name='tournaments' AND column_name='registration_version'")"
  [[ "${columns}" == "1" ]] || die "expected registration_version, got ${columns}"
  duplicates="$(query "${DATABASE}" -e "SELECT COUNT(*) FROM roles")"
  [[ "${duplicates}" == "1" ]] || die "expected duplicate roles to be removed, got ${duplicates} rows"
  indexes="$(query "${DATABASE}" -e "SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema='${DATABASE}' AND table_name='roles' AND index_name='uk_roles_tenant_tournament_participant_type'")"
  [[ "${indexes}" == "1" ]] || die "expected the role unique index, got ${indexes}"
}

create_legacy_schema() {
  query -e "DROP DATABASE IF EXISTS ${DATABASE}; CREATE DATABASE ${DATABASE};"
  docker exec -i -e MYSQL_PWD="${PASSWORD}" "${container}" mysql -uroot "${DATABASE}" <<'SQL'
CREATE TABLE tournaments (
    id INT NOT NULL PRIMARY KEY,
    tenant_id INT NOT NULL,
    name VARCHAR(255) NOT NULL
);
CREATE TABLE roles (
    id INT NOT NULL PRIMARY KEY,
    tenant_id INT NOT NULL,
    tournament INT NOT NULL,
    participant INT NOT NULL,
    role_type VARCHAR(32) NOT NULL
);
INSERT INTO tournaments (id, tenant_id, name) VALUES (1, 1, 'Cup');
INSERT INTO roles (id, tenant_id, tournament, participant, role_type) VALUES
    (1, 1, 1, 10, 'COMPETITOR'),
    (2, 1, 1, 10, 'COMPETITOR');
SQL
}

create_partial_schema() {
  query -e "DROP DATABASE IF EXISTS ${DATABASE}; CREATE DATABASE ${DATABASE};"
  docker exec -i -e MYSQL_PWD="${PASSWORD}" "${container}" mysql -uroot "${DATABASE}" <<'SQL'
CREATE TABLE tournaments (
    id INT NOT NULL PRIMARY KEY,
    tenant_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    registration_version INT NOT NULL DEFAULT 1
);
CREATE TABLE roles (
    id INT NOT NULL PRIMARY KEY,
    tenant_id INT NOT NULL,
    tournament INT NOT NULL,
    participant INT NOT NULL,
    role_type VARCHAR(32) NOT NULL,
    team_preference VARCHAR(255) NULL
);
INSERT INTO tournaments (id, tenant_id, name) VALUES (1, 1, 'Cup');
INSERT INTO roles (id, tenant_id, tournament, participant, role_type) VALUES
    (1, 1, 1, 10, 'COMPETITOR'),
    (2, 1, 1, 10, 'COMPETITOR');
SQL
}

apply_migration() {
  docker exec -i -e MYSQL_PWD="${PASSWORD}" "${container}" mysql -uroot "${DATABASE}" < "${MIGRATION}"
}

for image in "${images[@]}"; do
  printf 'Testing %s\n' "${image}"
  container="ktm-migration-$(printf '%s' "${image}" | tr ':/.' '---')"
  docker rm -f "${container}" >/dev/null 2>&1 || true
  trap 'docker rm -f "${container}" >/dev/null 2>&1 || true' EXIT

  docker run -d --name "${container}" \
    -e MYSQL_ROOT_PASSWORD="${PASSWORD}" \
    -e MYSQL_DATABASE="${DATABASE}" \
    "${image}" >/dev/null

  ready=""
  for _ in {1..90}; do
    if query -e 'SELECT 1' >/dev/null 2>&1; then
      ready="yes"
      break
    fi
    sleep 2
  done
  [[ -n "${ready}" ]] || die "${image} did not become ready"

  create_legacy_schema
  apply_migration
  verify_schema
  apply_migration
  verify_schema

  create_partial_schema
  apply_migration
  verify_schema

  docker rm -f "${container}" >/dev/null
  trap - EXIT
  printf '%s: repeated and partial migrations OK\n' "${image}"
done
