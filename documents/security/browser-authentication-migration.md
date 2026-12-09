# Browser authentication migration: cookie and CSRF flow

This document describes the cookie-based browser authentication introduced for
#1023, part of #995. Bearer authentication remains available for API clients and
automation.

## Behaviour

The web frontend no longer stores or reads the access JWT. It opts into cookie
mode by sending `X-Kendo-Auth-Mode: cookie` on backend requests, and the backend
answers with:

| Cookie | Value | Attributes |
|--------|-------|------------|
| `__Host-kendo-session` | Signed JWT access token | `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, host-only |
| `XSRF-TOKEN` | Random CSRF token | `Secure`, `SameSite=Lax`, `Path=/`, readable by JavaScript |

The `__Host-` prefix forces the session cookie to be host-only and `Path=/`, and
the backend rejects blank or malformed token values rather than issuing an
insecure cookie. The frontend never stores the JWT in `localStorage`,
`sessionStorage`, response bodies or log output; only non-secret metadata
(expiry, tenant, roles and the `X-Session` audit correlation id) is persisted.
Legacy `.jwt` entries left by older versions are deleted on startup.

Login, guest access, participant access, tenant selection and renewal all issue
the same cookies in cookie mode. Renewal uses `POST /auth/jwt/renew`; the legacy
`GET` form is retained for existing Bearer clients, while a cookie-authenticated
`GET` renewal is rejected so a cross-site navigation cannot rotate the session.
`POST /auth/logout` clears both cookies with the same path and attributes.

### Credential precedence

A present `Authorization` header always wins and is treated as a Bearer request;
the session cookie is ignored. The cookie is only read when no `Authorization`
header is sent. This prevents an attacker-controlled header from forcing a
fallback to the ambient cookie and bypassing the CSRF check. Bearer responses keep
returning the JWT in the `Authorization` header, while cookie responses omit it
and expose only `Expires`, `X-Session`, `X-Tenant-Id` and `X-Roles`.

### CSRF protection

Cookie-authenticated state-changing requests must echo the `XSRF-TOKEN` cookie in
the `X-XSRF-TOKEN` header. The backend compares both values in constant time.
`SameSite` and CORS are defence in depth, not substitutes for the double-submit
token. Requests that still carry only an expired or malformed cookie are not
treated as authenticated, so they cannot block a fresh login. Public login and
self-registration endpoints do not act on the ambient session and therefore skip
the token requirement, but every mutating request that sends an `Origin` header
must still come from the application origin or a configured CORS origin. Native
clients that do not send `Origin` keep working.

### WebSockets

The HTTP handshake copies the session cookie into short-lived STOMP session
attributes. The STOMP `CONNECT` handler falls back to that token when no
`JWT-Token` header is present. The existing endpoint origin allow-list still
rejects cross-site handshakes, and subscriptions keep the same tenant and role
authorization. Non-browser clients may continue to set the `JWT-Token` header.

## Deployment requirements

Cookies are always `Secure`. Serving the browser application and the API from
the same HTTPS site (for example through one reverse proxy) is the supported
deployment. `SameSite=Lax` allows the same-site cross-port development
topology used by Docker Compose. Genuinely cross-site deployments may be blocked
by browser third-party-cookie restrictions even with `SameSite=None; Secure`,
so they must use a shared origin instead. Never downgrade the cookie to an
insecure one to make a deployment work.

CORS must list the frontend origin explicitly; wildcards are rejected. The
allowed headers include `X-Kendo-Auth-Mode`, `X-XSRF-TOKEN`, `X-Session` and the
registration invitation header, and the exposed headers include the non-secret
authentication metadata above.

## Compatibility and rollback

* Bearer clients, scripts and automated tests that send `Authorization: Bearer`
  are unchanged and are not subject to CSRF checks.
* Old frontends that still read the JWT from `localStorage` keep working against
  a Bearer-mode backend, but should be upgraded with the release.
* Rolling back to a Bearer-only release leaves browser users logged out because
  the new frontend does not persist a JWT; they only need to log in again.
* Rolling forward again reissues cookies at the next login or renewal.

## Remaining hardening notes

The CSP and CORS settings are unchanged and remain defence in depth. `HttpOnly`
makes direct JWT extraction harder, but does not prevent an XSS from performing
actions in the victim's session. Logging, diagnostics and error responses never
include session cookies, JWTs or CSRF tokens, and existing databases and
encryption keys are not modified by this migration.

## Verification

The suite covers cookie attributes and parsing, credential precedence, origin
validation, CSRF acceptance and rejection, login/failed login, logout, renewal,
tenant switching, guest and participant flows, WebSocket reconnects, and browser
E2E checks asserting that no access JWT appears in `localStorage`,
`sessionStorage` or JavaScript-visible responses.
