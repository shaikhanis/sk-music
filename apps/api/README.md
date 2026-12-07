# apps/api — SK API (Phase 2, not built yet)

This folder is intentionally empty in Phase 1: the web app runs entirely on the local demo catalogue and makes no network calls.

Phase 2 builds the API described in [docs/PHASE-2-PLAN.md](../../docs/PHASE-2-PLAN.md):

- Fastify on Node.js, with schemas generated from `@sk/api-contracts`
- PostgreSQL with parameterised queries and migrations
- Accounts: Argon2id password hashing, Google OAuth (OIDC + PKCE), HttpOnly session cookies, CSRF protection, rate limiting, and MFA for admins
- Server-side role-based access for admin, curator and listener roles and for family room roles; audit logging
- DPDP Act flows: consent records, data export and account deletion

Secrets (database URL, OAuth client secret, provider API keys) will live **only** here, loaded from a secret manager. They never go in a `VITE_` variable and are never committed.
