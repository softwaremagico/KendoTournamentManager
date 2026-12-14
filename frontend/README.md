# Kendo Tournament Manager NG — Frontend

[![Powered by](https://img.shields.io/badge/powered%20by%20angular-red.svg?logo=angular&logoColor=white)]()
[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=kendo-tournament-frontend&metric=vulnerabilities)](https://sonarcloud.io/summary/new_code?id=kendo-tournament-frontend)
[![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=kendo-tournament-frontend&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=kendo-tournament-frontend)
[![Bugs](https://sonarcloud.io/api/project_badges/measure?project=kendo-tournament-frontend&metric=bugs)](https://sonarcloud.io/summary/new_code?id=kendo-tournament-frontend)
[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=kendo-tournament-frontend&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=kendo-tournament-frontend)
[![Docker Pulls](https://img.shields.io/docker/pulls/softwaremagico/kendo-tournament-manager-frontend)](https://hub.docker.com/r/softwaremagico/kendo-tournament-manager-frontend)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-brightgreen.svg)](https://github.com/softwaremagico/KendoTournamentManager/blob/main/LICENSE)

---

## Browser content security

The frontend HTML includes a Content Security Policy that blocks inline scripts,
objects and scripts from other origins. Angular component styles use a per-response
nonce: the frontend server must replace every occurrence of `__CSP_NONCE__` in
`index.html` with the same fresh, unpredictable nonce on each response and must
not cache the resulting HTML. The supplied nginx configurations use `$request_id`
and `Cache-Control: no-store`. A static server without this substitution will
block component styles; never replace the placeholder with a fixed value.

A nonce only authorises `<style>` elements, not inline `style` attributes. The
icon collection and the chart library render SVG and tooltip markup with style
attributes, so `style-src-attr 'unsafe-inline'` is enabled for those attributes.
This does not relax the rules for `<style>` elements: they still require the
response nonce and a nonce is never valid for an attribute. An injected style
attribute is limited to presentation changes and cannot execute JavaScript.

Google Fonts are permitted. HTTP(S) and WebSocket connections remain permitted
for deployments where the API is on another origin. Operators can apply a
stricter HTTP response header for their specific API origins. A meta policy
cannot enforce `frame-ancestors`; configure that response header at the reverse
proxy. CSP is defense in depth and does not make browser-stored credentials
inaccessible to JavaScript.

The supplied nginx frontend configurations also send
`Content-Security-Policy-Report-Only: frame-ancestors 'self'` on the entry
document. This proposes a same-origin framing restriction without enforcing it
or changing the existing meta policy. No reporting endpoint or central collection
is configured, so it does not provide production telemetry. Browsers differ in
whether they surface report-only `frame-ancestors` violations in developer tools;
the presence of the header alone is not evidence that embedding is compatible.
The browser E2E suite checks that Chrome logs a violation for a cross-origin
iframe while still loading the application. This verifies local observation in
Chrome, not report delivery or compatibility with every browser.
Operators who need central reports must configure a trusted reporting endpoint
and consider the privacy of URLs in reports. This header is not added by
`ng serve` or third-party static servers; configure their HTTP response headers
separately. After validating all deployments, enforcement can be considered as a
separate change. The report-only header does not replace an enforced
`frame-ancestors` header at a reverse proxy.

For an opt-in evaluation, operators can configure their own reporting service
and add a policy with `report-uri` and/or `report-to` on the **HTML response**.
For example, after replacing the endpoint with a real, trusted HTTPS service:

```nginx
add_header Reporting-Endpoints 'csp="https://reports.example.org/csp"' always;
add_header Content-Security-Policy-Report-Only "frame-ancestors 'self'; report-to csp; report-uri https://reports.example.org/csp" always;
```

Configure this in the location that actually serves `index.html`, including
internal redirects from `/`; nginx `add_header` inheritance changes when a
location defines its own headers. The legacy `report-uri` provides compatibility
with browsers lacking the Reporting API. Browser support and report delivery
vary, so verify them in each supported browser with both same-origin and
cross-origin embedding before drawing conclusions. Do not send reports to the
example domain. CSP reports can contain page URLs and other potentially
sensitive data: restrict access and retention, rate-limit the collector and
avoid recording URL fragments, query strings or credentials. The application
does not provide or operate a reporting collector.

## Description

This is the **Angular frontend** for the [Kendo Tournament Manager NG](https://github.com/softwaremagico/KendoTournamentManager),
a comprehensive web application designed to efficiently manage kendo tournament data.
It provides a modern, responsive interface to handle tournaments of varying sizes and formats,
from small club events to large professional competitions.

Built with **Angular 22** and the **Wizardry Theme** (by BiiT Solutions), the frontend communicates with a Java Spring Boot backend via REST API
and supports real-time score updates through WebSockets (STOMP over SockJS).

Key features exposed through this UI include:

- **Tournament management**: create and manage tournaments in multiple formats (league, championship, etc.)
- **Participant & team management**: register competitors, assign them to teams and clubs
- **Fight tracking**: create fights, score duels in real time and handle tie-breaking
- **Statistics & rankings**: view detailed per-participant and per-tournament statistics
- **Achievements**: gamification system to encourage club member participation
- **QR codes**: generate QR codes for tournaments and participants
- **Role-based access control (RBAC)**: manage users with different roles and permissions
- **Internationalization (i18n)**: multi-language support via [Transloco](https://ngneat.github.io/transloco/) (Spanish, English, Italian and more)
- **PDF export**: export brackets and results to PDF using jsPDF

For further details on the application functionality, refer to the
[wiki](https://github.com/softwaremagico/KendoTournamentManager/wiki).

---

## Tech Stack

| Technology | Version |
|---|---|
| Angular | 22.2.6 |
| Angular Material | 22.2.7 |
| Transloco (i18n) | ^8.4.0 |
| RxJS | 7.8.2 |
| STOMP / WebSockets | @stomp/rx-stomp ^2.0.0 |
| jsPDF | ^4.2.1 |
| TypeScript | 6.0.3 |
| Karma + Jasmine | (unit tests) |

---

## Project Structure

```
src/
├── app/
│   ├── components/          # Reusable UI components
│   │   ├── achievement-tile/        # Single achievement display
│   │   ├── achievement-wall/        # Full achievements panel
│   │   ├── charts/                  # Statistical chart components
│   │   ├── competitors-ranking/     # Competitor ranking tables
│   │   ├── fight/                   # Fight display and scoring
│   │   ├── fight-creator/           # Fight generation wizard
│   │   ├── fight-statistics-panel/  # Fight stats overview
│   │   ├── navigation/              # Top navigation bar
│   │   ├── participant-picture/     # Participant photo component
│   │   ├── participant-qr-code/     # QR code for participants
│   │   ├── team-card/               # Team display card
│   │   ├── team-ranking/            # Team ranking table
│   │   ├── timer/                   # Match countdown timer
│   │   ├── tournament-brackets/     # Read-only bracket view
│   │   ├── tournament-brackets-editor/ # Editable bracket
│   │   ├── tournament-qr-code/      # QR code for tournaments
│   │   ├── untie-fight/             # Tie-breaking fight creator
│   │   └── ...                      # Other shared components
│   ├── forms/               # Reactive forms for data entry
│   │   ├── club-form/               # Club creation/edit form
│   │   ├── participant-form/        # Participant registration form
│   │   ├── tournament-form/         # Tournament setup form
│   │   └── ...
│   ├── interceptors/        # HTTP interceptors (auth headers, JWT, error handling)
│   ├── models/              # TypeScript interfaces and domain models
│   │   ├── tournament.ts            # Tournament model
│   │   ├── participant.ts           # Participant model
│   │   ├── fight.ts                 # Fight model
│   │   ├── duel.ts                  # Duel model
│   │   ├── team.ts                  # Team model
│   │   ├── achievement.model.ts     # Achievement model
│   │   └── ...                      # Other domain models
│   ├── pipes/               # Custom Angular pipes
│   ├── services/            # Services for API communication
│   │   ├── tournament.service.ts    # Tournament CRUD
│   │   ├── participant.service.ts   # Participant CRUD
│   │   ├── fight.service.ts         # Fight operations
│   │   ├── ranking.service.ts       # Rankings & scores
│   │   ├── statistics.service.ts    # Statistics retrieval
│   │   ├── login.service.ts         # Authentication
│   │   ├── achievements.service.ts  # Achievements
│   │   └── ...                      # Other domain services
│   ├── utils/               # Utility classes and helpers
│   ├── views/               # Routed page views
│   │   ├── login/                   # Login page
│   │   ├── tournament-list/         # Tournament list view
│   │   ├── participant-list/        # Participant management view
│   │   ├── club-list/               # Club management view
│   │   ├── fight-list/              # Fight list and scoring view
│   │   ├── tournament-statistics/   # Tournament statistics view
│   │   ├── participant-statistics/  # Participant statistics view
│   │   └── ...
│   └── websockets/          # WebSocket (STOMP) integration for real-time updates
├── assets/
│   ├── audio/               # Sound effects for scoring events
│   ├── i18n/                # Translation files (JSON)
│   ├── icons/               # Application icons
│   └── img/                 # Images and graphics
├── environments/            # Environment-specific configuration
│   ├── environment.ts            # Development configuration
│   ├── environment.prod.ts       # Production configuration
│   └── environment.docker.ts     # Docker deployment configuration
└── styles.scss              # Global styles
```

---

## Configure

In the [environment folder](src/environments), there are various files for storing configuration variables related to the server.
Ensure you set the backend server URL appropriately if your frontend and backend run on different hosts:

```typescript
backendUrl: "http://localhost:8080/kendo-tournament-backend"
```

| Environment file | Used for |
|-----------------|---------|
| `environment.ts` | Local development (`ng serve`) |
| `environment.prod.ts` | Production build from release binaries |
| `environment.docker.ts` | Docker deployment — variables are injected at runtime via `config.js` |

When deploying via Docker, the backend URL and WebSocket URL are configured through the `config.js` file that is
mounted into the container at runtime (see the [Docker documentation](../docker/README.md) for details).

---

## Development server

Run `ng serve` to start a local development server. Navigate to `http://localhost:4200/`.
The application will automatically reload on any source file change.

For a production configuration:

```bash
ng serve --configuration=production
```

---

## Build

```bash
ng build
```

For a production build:

```bash
ng build --configuration=production
```

The compiled artifacts will be placed in the `dist/` directory and can be served by any static web server (Apache, Nginx, etc.).

---

## Running unit tests

Run the following command to execute the unit test suite using [Karma](https://karma-runner.github.io):

```bash
npm test -- --watch=false 
```

### Check coverage

Run tests with code coverage report:

```bash
npm run test -- --browsers=ChromeHeadless --watch=false --code-coverage 2>&1 | tail -120
```

---

## Docker

A Docker image is available on Docker Hub:

```bash
docker pull softwaremagico/kendo-tournament-manager-frontend
```

For full deployment including backend and reverse proxy, refer to the
[Docker documentation](../docker/README.md) and the
[wiki](https://github.com/softwaremagico/KendoTournamentManager/wiki/Installation-using-docker-hub).

---

## Related modules

| Module | Description |
|--------|-------------|
| [Backend](../backend/README.md) | Java Spring Boot REST API that this frontend consumes |
| [Docker](../docker/README.md) | Docker Compose configuration for full-stack deployment |
| [docker-examples](../docker-examples/) | Ready-to-use `docker-compose.yml` examples for various scenarios |

---

> For full application documentation, installation guides, and usage examples, visit the
> [project wiki](https://github.com/softwaremagico/KendoTournamentManager/wiki).

| Module | Description |
|---|---|
| [Backend](../backend/README.md) | Java Spring Boot REST API |
| [Docker](../docker/README.md) | Docker Compose deployment |
| [Wiki](https://github.com/softwaremagico/KendoTournamentManager/wiki) | Full documentation |

---

## Incremental Vitest migration

The migration branch runs the converted utilities, models and pipes with
`npm run test:vitest` using jsdom. Other tests still require conversion from
Jasmine; because some converted tests use Vitest mocks, the original Karma
suite on this branch is no longer expected to pass. Use `main` for the
unchanged Karma baseline until migration is complete. This partial suite does
not replace real-browser testing or the existing coverage thresholds. Migrate
the remaining tests in batches and update CI and coverage reporting before
removing Karma.

## License

This project is licensed under the [AGPL License v3.0](https://github.com/softwaremagico/KendoTournamentManager/blob/main/LICENSE).
