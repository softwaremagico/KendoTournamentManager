#!/usr/bin/env python3
"""Check rendered health probes for every supported Compose deployment."""
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
CASES = (
    ("docker/docker-compose.yml", "kendo-tournament-", "postgres"),
    ("docker-examples/localhost-with-reverse-proxy/docker-compose.yml", "kendo-tournament-", "postgres"),
    ("docker-examples/localhost-without-reverse-proxy/docker-compose.yml", "kendo-tournament-", "postgres"),
    ("docker-examples/local-build/docker-compose.yml", "kendo-tournament-", "postgres"),
    ("docker-examples/official-docker-image/docker-compose.yml", "kendo-tournament-", "mysql"),
    ("backend/kendo-tournament-e2e/docker-compose.app.yml", "", "mysql"),
    ("backend/kendo-tournament-e2e/docker-compose.e2e.yml", "", "mysql"),
)


class ComposeHealthchecksTest(unittest.TestCase):
    def test_all_compose_service_probes(self):
        for name, prefix, database in CASES:
            with self.subTest(compose=name):
                result = subprocess.run(
                    ["docker", "compose", "-f", str(ROOT / name), "config", "--no-interpolate", "--format", "json"],
                    check=True, text=True, capture_output=True,
                )
                services = json.loads(result.stdout)["services"]
                for service in ("backend", "frontend", "database"):
                    probe = services[prefix + service]["healthcheck"]
                    self.assertGreater(probe.get("retries", 0), 0, (name, service))
                    test = probe["test"]
                    command = " ".join(test) if isinstance(test, list) else test
                    if service == "backend":
                        self.assertIn("/kendo-tournament-backend/info/health-check", command, name)
                        self.assertNotIn("healthcheck.sh", command, name)
                    elif service == "frontend":
                        self.assertIn("http://", command, name)
                    elif database == "mysql":
                        self.assertIn("SELECT 1", command, name)
                        self.assertIn("MYSQL_USER", command, name)
                        self.assertIn("MYSQL_DATABASE", command, name)
                    else:
                        self.assertIn("pg_isready", command, name)
                        self.assertIn("POSTGRES_USER", command, name)
                        self.assertIn("POSTGRES_DB", command, name)


if __name__ == "__main__":
    unittest.main()
