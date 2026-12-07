# @sk/api — SK API

The server behind accounts, the synced library, family groups, notifications, the assistant and the admin console. Routes, data model and security controls are described in [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- Express 5, MongoDB through Mongoose 9, Zod 4 validation
- Argon2id passwords, 15-minute JWT access tokens, rotating refresh tokens in an httpOnly cookie
- Every route validates its input and checks roles and ownership on the server

## Run

```bash
npm run dev:api                      # from the repo root: http://localhost:4000/api/v1 (needs MONGODB_URI)
npm run dev:memory -w @sk/api        # same, on a temporary in-memory MongoDB
npm test -w @sk/api                  # 47 tests against an in-memory MongoDB
```

In production it runs as the Vercel function `api/v1/index.js`; in `npm run dev` and `npm run preview` the Vite server mounts it at `/api/v1`. Configuration comes only from environment variables (see `.env.example`); secrets are never logged or returned.
