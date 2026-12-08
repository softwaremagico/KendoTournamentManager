# Browser authentication migration: security requirements

This document records the design constraints for #1023, part of #995. It does
not enable cookie authentication or change the current Bearer API.

## Current behavior and compatibility

The browser stores the JWT in `localStorage`; HTTP requests and STOMP CONNECT
frames use that token. Login, guest access, participant access, tenant switching
and renewal return tokens to JavaScript. Some external API clients and E2E tests
also use Bearer authentication. Replacing only the HTTP interceptor would break
renewal and WebSockets while leaving other copies of the token accessible.

The application supports frontend and backend on different origins, guest and
participant links, multiple tenants and HTTP development environments. A
host-only backend cookie can be used across origins only when browser cookie
policy permits it; genuinely cross-site deployments may be blocked by browser
third-party-cookie restrictions even with `SameSite=None; Secure`. A shared
HTTPS origin through a reverse proxy is the preferred deployment. Never silently
downgrade a production cookie to an insecure one to make a deployment work.

## Required properties

1. A browser session must not expose its access JWT in JavaScript-readable
   storage, response bodies, response headers, URLs, logs or STOMP headers.
   The existing Bearer API may remain available to explicitly selected
   non-browser clients; the browser flow must not silently fall back to it.
2. Authentication cookies must be host-only, `HttpOnly`, `Secure`, scoped to
   the necessary path and have an explicit, documented `SameSite` policy and
   bounded lifetime. Test cookie deletion with the same path and attributes.
3. Cookie-authenticated state-changing requests must have CSRF protection.
   `SameSite` and CORS are supplementary protections, not substitutes for a
   server-validated token. Bearer requests must not accidentally bypass the
   cookie-specific check by adding an invalid or attacker-controlled header.
4. Protect login, logout, renewal and tenant selection against login CSRF and
   session fixation. The frontend renews via POST, but legacy Bearer clients
   retain GET compatibility. A future cookie flow must reject cookie-authenticated
   GET renewal rather than exempting it from CSRF because of its method.
5. Explicitly defined CORS origins, credentialed requests and the CSRF token
   bootstrap must work without making secrets readable by untrusted origins.
   Public registration and signed invitation endpoints must remain usable
   without an authenticated session.
6. WebSocket handshakes must validate the origin and establish an authenticated
   principal without exposing a JWT to browser JavaScript. Keep the existing
   tenant and role authorization on subscriptions and message delivery.
7. Session restoration, expiry, logout and tenant switching must not expose
   stale privileges. Decide and test how regular, guest and participant sessions
   interact across browser tabs: cookies are shared, unlike per-tab storage.
8. Logging, diagnostics and error responses must not reveal session cookies,
   JWTs or CSRF tokens. Existing databases and encryption keys are not reset.

## Required verification before switching the frontend

- Unit and integration tests for valid, absent, malformed and expired
  credentials; cookie attributes; credential precedence; origin checks; and
  CSRF rejection of cross-site and missing/incorrect-token mutations.
- Login, failed login, logout, renewal, tenant switch and disabled-user tests;
  include replay, concurrent sessions and token expiry.
- Browser E2E tests for regular users, guests, participants, reloads, multiple
  tabs, WebSocket reconnect and explicit cross-origin deployments. Verify that
  no access JWT is present in `localStorage`, `sessionStorage` or JS-visible
  responses.
- API compatibility tests showing that Bearer clients keep working without
  allowing a forged Bearer header to bypass cookie CSRF protection.
- A documented rollout and rollback path, including proxy/HTTPS requirements,
  configuration, third-party-cookie limitations and legacy-client migration.

The existing CSP is defense in depth. `HttpOnly` makes direct JWT extraction
harder but does not prevent an XSS from performing actions in the victim's
session. This migration must not weaken the existing CSP or CORS settings.
