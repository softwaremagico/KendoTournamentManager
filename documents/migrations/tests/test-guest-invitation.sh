#!/usr/bin/env bash
# Run against disposable local containers; verifies both migrations and reruns.
set -euo pipefail
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mysql_container="ktm-guest-mysql-$$"
postgres_container="ktm-guest-postgres-$$"
cleanup() {
  docker rm -f "$mysql_container" "$postgres_container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --name "$mysql_container" -e MYSQL_ROOT_PASSWORD=test -e MYSQL_DATABASE=ktm mysql:8.0.46 >/dev/null
docker run -d --name "$postgres_container" -e POSTGRES_PASSWORD=test -e POSTGRES_DB=ktm postgres:14 >/dev/null
for attempt in {1..90}; do
  if docker exec -e MYSQL_PWD=test "$mysql_container" mysql -uroot ktm -e 'SELECT 1' >/dev/null 2>&1 \
      && docker exec "$postgres_container" pg_isready -U postgres -d ktm >/dev/null 2>&1; then
    break
  fi
  if [[ "$attempt" == 90 ]]; then
    echo "Databases did not start" >&2
    exit 1
  fi
  sleep 1
done

docker exec -e MYSQL_PWD=test "$mysql_container" mysql -uroot ktm -e 'CREATE TABLE tournaments (id INT PRIMARY KEY); INSERT INTO tournaments VALUES (1);'
docker exec "$postgres_container" psql -U postgres -d ktm -v ON_ERROR_STOP=1 \
  -c 'CREATE TABLE tournaments (id INTEGER PRIMARY KEY); INSERT INTO tournaments VALUES (1);' >/dev/null
for attempt in 1 2; do
  docker exec -i -e MYSQL_PWD=test "$mysql_container" mysql -uroot ktm < "$dir/3.8.0-guest-invitation-mysql.sql"
  docker exec -i "$postgres_container" psql -U postgres -d ktm -v ON_ERROR_STOP=1 \
    < "$dir/3.8.0-guest-invitation-postgresql.sql" >/dev/null
done
mysql_value="$(docker exec -e MYSQL_PWD=test "$mysql_container" mysql -uroot -N -B ktm -e 'SELECT guest_invitation_version FROM tournaments WHERE id=1')"
postgres_value="$(docker exec "$postgres_container" psql -U postgres -d ktm -t -A -c 'SELECT guest_invitation_version FROM tournaments WHERE id=1')"
[[ "$mysql_value" == 1 && "$postgres_value" == 1 ]]
echo "Guest invitation migrations passed for MySQL 8.0.46 and PostgreSQL 14."
