#!/usr/bin/env python3
"""Fail when docker/.env drifts from the backend POM version.

The Docker Hub workflow resolves the image/release version from the POM (or the
release tag). docker/.env keeps a version for local compose builds, so it must
stay aligned or local images would be built from a different release.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
POM = ROOT / "backend" / "pom.xml"
ENV = ROOT / "docker" / ".env"


def pom_version() -> str:
    match = re.search(r"<version>([^<]+)</version>", POM.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit("Unable to read <version> from backend/pom.xml")
    return match.group(1).strip()


def env_version() -> str:
    for line in ENV.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith("version="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit("Unable to read version= from docker/.env")


def main() -> int:
    expected = f"v{pom_version()}"
    actual = env_version()
    if actual != expected:
        print(
            f"docker/.env version '{actual}' does not match backend/pom.xml version '{expected}'. "
            "Update docker/.env or make the versions match before publishing Docker images.",
            file=sys.stderr,
        )
        return 1
    print(f"OK docker/.env version matches POM ({expected})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
