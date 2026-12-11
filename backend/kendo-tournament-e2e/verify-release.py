#!/usr/bin/env python3
"""Verify that a release is actually consumable on every publication channel.

Docker Hub images and Maven Central artifacts appear asynchronously after a
release is published, so every channel is retried with a bounded budget until
all of them are available or the timeout expires.

Run it manually with:

    python3 backend/kendo-tournament-e2e/verify-release.py v3.8.0

The GitHub Packages channel needs a token with ``packages:read``. The script
uses ``GITHUB_TOKEN``/``GH_TOKEN`` when present and otherwise falls back to
``gh auth token``.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

DEFAULT_REPOSITORY = "softwaremagico/KendoTournamentManager"
MAVEN_CENTRAL = "https://repo1.maven.org/maven2"
DOCKERHUB_API = "https://hub.docker.com/v2/repositories"
DOCKER_REPOSITORY = "softwaremagico/kendo-tournament-manager"
GITHUB_PACKAGES = "https://maven.pkg.github.com"
GROUP_PATH = "com/softwaremagico"

# The parent POM and the library modules are published to Maven Central. The
# REST module is excluded by maven-deploy-plugin for GitHub Packages but the
# Central publishing extension still deploys it.
CENTRAL_ARTIFACTS = (
    "kendo-tournament-backend",
    "kendo-tournament-logger",
    "kendo-tournament-persistence",
    "kendo-tournament-core",
    "kendo-tournament-pdf",
    "kendo-tournament-rest",
)
PACKAGES_ARTIFACTS = (
    "kendo-tournament-backend",
    "kendo-tournament-logger",
    "kendo-tournament-persistence",
    "kendo-tournament-core",
    "kendo-tournament-pdf",
)
POM_ONLY_ARTIFACTS = {"kendo-tournament-backend"}

DOCKER_IMAGES = ("backend", "frontend", "rproxy")
# The workflow pushes "latest" before the version tag, so the version tag can
# legitimately be a few seconds newer. A stale latest tag is usually days old.
LATEST_TOLERANCE = timedelta(minutes=15)
REQUIRED_RELEASE_ASSETS = (
    "kendo-tournament-backend.jar",
    "kendo-tournament-frontend-docker.zip",
    "kendo-tournament-frontend.zip",
)
ALL_CHECKS = ("release", "maven", "docker", "packages")


class CheckError(Exception):
    """A publication channel is not ready yet."""


@dataclass
class Context:
    tag: str
    maven_version: str
    repository: str
    github_token: str | None
    not_before: datetime | None


def _request(url: str, token: str | None = None, method: str = "GET") -> tuple[int | None, bytes]:
    headers = {"User-Agent": "kendo-tournament-release-verifier"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, b""
    except urllib.error.URLError as error:
        return None, str(error.reason).encode()


def _json(url: str, token: str | None = None) -> tuple[int | None, dict | list | None]:
    status, body = _request(url, token=token)
    if status != 200:
        return status, None
    try:
        return status, json.loads(body)
    except json.JSONDecodeError:
        return status, None


def _metadata_versions(body: bytes) -> set[str]:
    try:
        root = ET.fromstring(body)
    except ET.ParseError:
        return set()
    return {element.text.strip() for element in root.iter("version") if element.text and element.text.strip()}


def _parse_timestamp(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def check_release(ctx: Context) -> None:
    status, data = _json(
        f"https://api.github.com/repos/{ctx.repository}/releases/tags/{ctx.tag}",
        token=ctx.github_token,
    )
    if status == 404:
        raise CheckError(f"GitHub release {ctx.tag} does not exist")
    if status != 200 or not isinstance(data, dict):
        raise CheckError(f"GitHub release API returned HTTP {status}")
    assets = {asset.get("name"): asset.get("size", 0) for asset in data.get("assets", [])}
    missing = [name for name in REQUIRED_RELEASE_ASSETS if not assets.get(name)]
    if missing:
        raise CheckError(f"missing or empty release assets: {', '.join(missing)}")


def check_maven_central(ctx: Context) -> None:
    problems: list[str] = []
    for artifact in CENTRAL_ARTIFACTS:
        metadata_status, metadata_body = _request(
            f"{MAVEN_CENTRAL}/{GROUP_PATH}/{artifact}/maven-metadata.xml"
        )
        if metadata_status != 200:
            problems.append(f"{artifact}: maven-metadata.xml returned HTTP {metadata_status}")
            continue
        if ctx.maven_version not in _metadata_versions(metadata_body):
            problems.append(f"{artifact}: {ctx.maven_version} is not in maven-metadata.xml")
            continue

        base = f"{MAVEN_CENTRAL}/{GROUP_PATH}/{artifact}/{ctx.maven_version}/{artifact}-{ctx.maven_version}"
        files = [f"{base}.pom", f"{base}.pom.asc"]
        if artifact not in POM_ONLY_ARTIFACTS:
            files.extend((f"{base}.jar", f"{base}.jar.asc"))
        for url in files:
            status, _ = _request(url, method="HEAD")
            if status != 200:
                problems.append(f"{url.removeprefix(MAVEN_CENTRAL + '/')} returned HTTP {status}")
    if problems:
        raise CheckError("; ".join(problems))


def check_docker_hub(ctx: Context) -> None:
    problems: list[str] = []
    for image in DOCKER_IMAGES:
        repository = f"{DOCKER_REPOSITORY}-{image}"
        tags: dict[str, datetime] = {}
        for tag in (ctx.tag, "latest"):
            status, data = _json(f"{DOCKERHUB_API}/{repository}/tags/{tag}")
            if status != 200 or not isinstance(data, dict):
                problems.append(f"{repository}:{tag} is missing (HTTP {status})")
                continue
            updated = data.get("last_updated")
            if not updated:
                problems.append(f"{repository}:{tag} has no last_updated value")
                continue
            tags[tag] = _parse_timestamp(updated)
        if len(tags) != 2:
            continue
        if tags["latest"] < tags[ctx.tag] - LATEST_TOLERANCE:
            problems.append(
                f"{repository}: latest was updated before {ctx.tag} "
                f"({tags['latest'].isoformat()} < {tags[ctx.tag].isoformat()})"
            )
        if ctx.not_before and tags[ctx.tag] < ctx.not_before - timedelta(minutes=2):
            problems.append(
                f"{repository}:{ctx.tag} was last published before the release "
                f"({tags[ctx.tag].isoformat()} < {ctx.not_before.isoformat()})"
            )
    if problems:
        raise CheckError("; ".join(problems))


def check_github_packages(ctx: Context) -> None:
    if not ctx.github_token:
        raise CheckError(
            "GitHub Packages verification needs GITHUB_TOKEN/GH_TOKEN with packages:read or an authenticated gh CLI"
        )
    expected = ctx.maven_version if ctx.maven_version.endswith("-SNAPSHOT") else f"{ctx.maven_version}-SNAPSHOT"
    problems: list[str] = []
    for artifact in PACKAGES_ARTIFACTS:
        status, body = _request(
            f"{GITHUB_PACKAGES}/{ctx.repository}/{GROUP_PATH}/{artifact}/maven-metadata.xml",
            token=ctx.github_token,
        )
        if status != 200:
            problems.append(f"{artifact}: maven-metadata.xml returned HTTP {status}")
            continue
        if expected not in _metadata_versions(body):
            problems.append(f"{artifact}: {expected} is not published")
    if problems:
        raise CheckError("; ".join(problems))


CHECKS = {
    "release": check_release,
    "maven": check_maven_central,
    "docker": check_docker_hub,
    "packages": check_github_packages,
}


def resolve_token() -> str | None:
    for variable in ("GITHUB_TOKEN", "GH_TOKEN"):
        value = os.environ.get(variable)
        if value:
            return value
    if shutil.which("gh"):
        result = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=False)
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
    return None


def normalize_version(raw: str) -> tuple[str, str]:
    tag = raw.strip()
    if not tag:
        raise ValueError("version must not be empty")
    if not tag.startswith("v"):
        tag = f"v{tag}"
    maven_version = tag[1:]
    if not re.fullmatch(r"[0-9]+(\.[0-9]+)*(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?", maven_version):
        raise ValueError(f"invalid release tag: {tag}")
    return tag, maven_version


def parse_arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("version", help="Release tag to verify, for example v3.8.0 or 3.8.0")
    parser.add_argument(
        "--repository",
        default=os.environ.get("GITHUB_REPOSITORY", DEFAULT_REPOSITORY),
        help="GitHub repository in owner/name form (default: GITHUB_REPOSITORY or the upstream repository)",
    )
    parser.add_argument("--timeout", type=int, default=3600, help="Total retry budget in seconds (default: 3600)")
    parser.add_argument("--interval", type=int, default=90, help="Seconds between attempts (default: 90)")
    parser.add_argument(
        "--only",
        default=",".join(ALL_CHECKS),
        help=f"Comma-separated channels to verify: {', '.join(ALL_CHECKS)}",
    )
    parser.add_argument(
        "--not-before",
        default=None,
        help="ISO-8601 release publication time; Docker image tags must have been published after it",
    )
    return parser.parse_args()


def main() -> int:
    arguments = parse_arguments()
    try:
        tag, maven_version = normalize_version(arguments.version)
    except ValueError as error:
        print(f"::error::{error}", file=sys.stderr)
        return 2

    selected = [name.strip() for name in arguments.only.split(",") if name.strip()]
    unknown = [name for name in selected if name not in CHECKS]
    if unknown:
        print(f"::error::unknown channels: {', '.join(unknown)}", file=sys.stderr)
        return 2

    not_before = None
    if arguments.not_before:
        try:
            not_before = _parse_timestamp(arguments.not_before)
        except ValueError:
            print(f"::error::invalid --not-before value: {arguments.not_before}", file=sys.stderr)
            return 2

    context = Context(
        tag=tag,
        maven_version=maven_version,
        repository=arguments.repository,
        github_token=resolve_token(),
        not_before=not_before,
    )

    print(f"Verifying {tag} (Maven version {maven_version}) on {', '.join(selected)}")
    deadline = time.monotonic() + max(arguments.timeout, 0)
    pending = set(selected)
    last_errors: dict[str, str] = {}
    attempt = 0
    while pending:
        attempt += 1
        print(f"Attempt {attempt}")
        for name in list(pending):
            try:
                CHECKS[name](context)
            except CheckError as error:
                last_errors[name] = str(error)
                print(f"  [wait] {name}: {error}")
            else:
                pending.discard(name)
                print(f"  [ok] {name}")
        if not pending:
            break
        if time.monotonic() + arguments.interval > deadline:
            break
        time.sleep(max(arguments.interval, 0))

    if pending:
        print("::error::Release verification failed; the following channels are not ready:", file=sys.stderr)
        for name in sorted(pending):
            print(f"::error::{name}: {last_errors.get(name, 'not available')}", file=sys.stderr)
        return 1

    print(f"Release {tag} is available on: {', '.join(selected)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
