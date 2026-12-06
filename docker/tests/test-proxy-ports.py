#!/usr/bin/env python3
"""Verify that proxy deployments do not publish application ports on the host."""
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[2]
compose_files = (
    "docker/docker-compose.yml",
    "docker-examples/localhost-with-reverse-proxy/docker-compose.yml",
    "docker-examples/official-docker-image/docker-compose.yml",
)

for compose_file in compose_files:
    output = subprocess.check_output(
        ["docker", "compose", "-f", str(root / compose_file), "config", "--no-interpolate", "--format", "json"],
        text=True,
    )
    services = json.loads(output)["services"]
    for service in ("kendo-tournament-frontend", "kendo-tournament-backend"):
        assert not services[service].get("ports"), f"{compose_file}: {service} publishes host ports"
    assert services["kendo-tournament-rproxy"].get("ports"), f"{compose_file}: proxy has no published ports"
    print(f"{compose_file}: OK")
