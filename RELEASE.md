# Create the frontend file.

```
ng build --configuration docker --output-hashing=all
```

And in folder `frontend/dist` zip the content of the folder `frontend` as `kendo-tournament-frontend-docker.zip`.

Or for a standard server

```
ng build --configuration production --output-hashing=all
```

And in folder `frontend/dist` zip the content of the folder `frontend` as `kendo-tournament-frontend.zip`.

# Create the backend file.

Access the backend folder and compile the backend project with the command:

```
mvn clean install
```

User the file generated on `kendo-tournament-rest/target/kendo-tournament-backend.jar`

# Update docker configuration

Update `docker/.env` with the new release tag (`version=vX.Y.Z`) and keep `release=${version}`.
This value selects which published GitHub release the local/source Docker build downloads; it is not the source of truth for
published Docker Hub image tags. The `Publish to Docker Hub` workflow resolves the image version from the checked-out POM/tag
and fails if it does not match, so keep `docker/.env` aligned with `backend/pom.xml` on release commits.

# Deploy library to GitHub and Maven Repository

## Automatic Maven Central Deployment

**New Workflow (Recommended)**

As of version 2.17.8+, deployments to Maven Central are now **automatic** via GitHub Actions:

1. **Create a release** (via GitHub UI or git tag)
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
   Or use GitHub UI: **Releases → Draft a new release → Publish**

2. **The workflow triggers automatically**:
   - The `maven-central-publish.yml` workflow detects the release
   - Builds the backend with Maven
   - Signs artifacts with GPG
   - Deploys to Maven Central

3. **Verify deployment** in workflow logs: **Actions → Publish to Maven Central**

See [`MAVEN_CENTRAL_SETUP.md`](MAVEN_CENTRAL_SETUP.md) for configuration details.

## Manual Deployment (Legacy)

For uploading a SNAPSHOT version on GitHub

```
 mvn deploy -DskipTests -DdeploySnapshot=true
```

For uploading a stable version to Maven Central

```
 mvn deploy -DskipTests -DdeployCentral=true
 mvn deploy -DskipTests -DdeployCentral=true
```
# Automation with GitHub Actions

Beginning with version `2.17.8`, the process of generating new releases has been automated.
Whenever a new pull request (PR) is created, a draft release is either generated or an existing draft is updated to include the information from the new PR,
as configured in `release-drafter.yml`.
It is essential that each PR includes appropriate labels to ensure accurate documentation generation.

To finalize a draft and create an official release, a new git tag corresponding to the new version must be created.
Subsequently, the system will package all relevant code and binaries directly into the release.

## Docker Hub images

`Publish to Docker Hub` runs automatically when a GitHub release is published and can also be run manually with
`workflow_dispatch`.

- Automatic runs publish the release tag (`vX.Y.Z`).
- Manual runs default to the version from `backend/pom.xml` on the selected ref. An optional `version` input can override it,
  but it must match the checked-out POM version; mismatches fail before any image is built or pushed.
- The workflow waits for the release assets before building, because the Dockerfiles download the published JAR/frontend ZIP.
- Before a manual republish, confirm the selected ref and version are the intended release; the workflow also pushes `latest`.

## Verify a published release

`Verify Release Publication` runs automatically when a release is published and can also be run manually with
`workflow_dispatch` (provide the release tag, for example `v3.8.0`). It checks that the release is consumable:

- GitHub release assets: `kendo-tournament-backend.jar`, `kendo-tournament-frontend-docker.zip` and
  `kendo-tournament-frontend.zip` exist and are not empty.
- Maven Central: `maven-metadata.xml` lists the version and the POM/JAR/`.asc` files are downloadable.
- Docker Hub: the `vX.Y.Z` and `latest` tags exist for the backend, frontend and rproxy images, and `latest` is not older
  than the release tag.
- GitHub Packages: the `X.Y.Z-SNAPSHOT` version is present for the published Maven modules.

Images and Maven artifacts propagate asynchronously, so the check retries for up to one hour by default. It fails with a
clear message naming the channel and artifact that is missing.

Run the same check locally (GitHub Packages uses `GITHUB_TOKEN`/`GH_TOKEN` or `gh auth token`):

```bash
python3 backend/kendo-tournament-e2e/verify-release.py v3.8.0
```

For a single attempt, use `--timeout 0`; to check fewer channels, use `--only release,maven,docker,packages`.