> **Superseded (2026-12-08).** This was the original Phase 2 plan. The API was built with Express and MongoDB, as the master prompt required, instead of Fastify and PostgreSQL. See [ARCHITECTURE.md](ARCHITECTURE.md) and [PROJECT_STATUS.md](PROJECT_STATUS.md) for what exists now.

# Phase 2 plan — accounts, API and sync

**Goal:** replace browser-only state with secure accounts and a server API, without changing the UI's provider-independent design. Real music providers follow in Phase 3.

## Scope

### 1. `apps/api` service
- Node.js (Fastify), with request and response validation built from `@sk/api-contracts`.
- Versioned REST API under `/v1`:
  - `/catalogue`, `/search`, `/me/library`, `/me/playlists`, `/me/history`, `/family-rooms`, `/admin/*`.
- PostgreSQL through a migration tool. Every query is parameterised, and no SQL is built with string concatenation.
- The music engine moves behind the API. The web app reads the same shapes through a thin client. axios is optional; `fetch` with a typed wrapper is preferred.

### 2. Authentication
- Email and password. Passwords are hashed with **Argon2id**, never stored or logged in plain text. Includes email verification and a reset flow with single-use, expiring tokens.
- Google sign-in through **OAuth 2.0 / OpenID Connect with PKCE**. Client secrets stay on the server only.
- Sessions use HttpOnly, Secure, SameSite=Lax cookies, with CSRF protection on state-changing requests. Access is short-lived and refresh tokens rotate.
- Rate limiting and lockout on auth endpoints.
- **MFA (TOTP) is required for admin roles.**

### 3. Authorisation (RBAC)
- Roles are `listener`, `curator` and `admin`. Family room roles (`owner`, `editor`, `listener`) are enforced on the server.
- The admin console becomes reachable only with the `admin` role and MFA. Every admin action goes to an append-only audit log.

### 4. Sync and migration
- On first sign-in, offer to import the localStorage library (likes, playlists, follows, settings) into the account, with explicit consent.
- History syncs only while "Remember listening history" is on.

### 5. Privacy and compliance (DPDP Act 2023)
- A consent record for each processing purpose: history, personalisation and family sharing.
- Self-service data export (JSON) and account deletion with a defined retention window.
- Collect only what is needed: no date of birth and no phone number. Personal data is masked in admin views by default, and revealing it needs a recorded reason.
- Logs contain request IDs and error codes, never personal data, tokens or passwords.

### 6. Security engineering
- Follow the OWASP ASVS L2 checklist and run threat modelling for auth and the family room.
- Dependency scanning (npm audit or Dependabot), secret scanning, and SAST in CI.
- TLS 1.2+ everywhere. Data at rest is encrypted with AES-256 (managed database encryption).
- Secrets come from a secret manager and are never committed. `.env.example` lists names only.
- Keep the strict CSP. Add `connect-src` for the API origin only.

### 7. Observability
- Structured logs, error tracking with PII scrubbing, and p95 latency and error-rate dashboards. These feed the admin "Error logs" and "API monitoring" pages, replacing the sample data.

## Out of scope for Phase 2
- Real audio playback (Phase 3: Jamendo Creative Commons and the official YouTube IFrame embed, each after terms review).
- Personal uploads and real family invites (Phase 4).
- Voice input and LLM intent parsing (Phase 5, behind the existing `validateCommand` schema).
- The mobile app (`apps/mobile`).

## Exit criteria
- All Phase 1 tests still pass, plus API contract tests, auth integration tests and authorisation tests (a listener cannot reach admin; a family listener cannot edit).
- A security review of auth and session handling is signed off.
- The privacy flows (consent, export, deletion) have been demonstrated end to end.
