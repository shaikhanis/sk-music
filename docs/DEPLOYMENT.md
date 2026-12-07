# Deploying SK Music Universe

One Vercel project serves everything from this repository:

| Part | Built from | Served as |
| --- | --- | --- |
| Web app | `apps/web` → `npm run build` → `apps/web/dist` | Static files with an SPA fallback |
| Provider lookups | `api/providers.js`, `api/youtube/*`, `api/jamendo/*` | Vercel Node.js functions |
| SK API (accounts, library, family, admin) | `apps/api` through `api/v1/index.js` | One Vercel Node.js function for `/api/v1/*` |
| Daily new-release sync | `GET /api/v1/jobs/sync-releases` | Vercel Cron, 03:30 UTC |
| Database | — | MongoDB Atlas (external) |

Vercel does **not** keep a server running between requests. The API is written for that: it connects to MongoDB on demand and reuses the connection while the function instance stays warm. Background work runs only through Vercel Cron, and there are no in-process timers.

## 1. MongoDB Atlas

1. Create a project and a cluster at cloud.mongodb.com. The free M0 tier is enough to start. Pick a region close to the Vercel function region, for example Mumbai (`ap-south-1`) with Vercel's `bom1`.
2. **Database Access** → add a database user with a long generated password and the built-in role **readWrite** on one database only, for example `sk-music`.
3. **Network Access.** Vercel functions do not have fixed IP addresses on the Hobby and Pro plans. Choose one:
   - Allow `0.0.0.0/0`, protected by the strong password and TLS. This is the common setup for serverless, and it is weaker than an IP allowlist.
   - Use Vercel's Secure Compute or static IPs (Enterprise or add-on) and allow only those.
4. **Connect → Drivers** → copy the `mongodb+srv://…` string, insert the password and the database name (`…mongodb.net/sk-music?retryWrites=true&w=majority`). This is `MONGODB_URI`. Keep it out of chat, tickets and the repository.
5. Turn on Atlas backups and alerts appropriate to the tier.

The API creates its indexes (unique, TTL) automatically on first use.

## 2. Environment variables

Add them in Vercel → Project → **Settings → Environment Variables**, for **Production** and **Preview**. All are server-side. Never use a `VITE_` prefix. `.env.example` describes each one.

| Variable | Needed for | Required? |
| --- | --- | --- |
| `MONGODB_URI` | Accounts and everything stored | Yes, for accounts |
| `JWT_ACCESS_SECRET` | Signing access tokens (at least 32 random characters) | Yes, for accounts |
| `PUBLIC_APP_URL` | Password-reset links, e.g. `https://<project>.vercel.app` | Yes, for password reset |
| `ADMIN_EMAILS` | Addresses that become admins when they register | To have an admin |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending password-reset email | For password reset |
| `YOUTUBE_API_KEY` | Finding official YouTube uploads for catalogue songs; release sync | For catalogue playback |
| `JAMENDO_CLIENT_ID` | Creative Commons audio (non-commercial) | Optional |
| `OPENAI_API_KEY` (`OPENAI_MODEL`) | Server-side assistant interpretation | Optional |
| `CRON_SECRET` | Authorising the daily sync (at least 24 random characters) | For the sync |
| `APP_ORIGINS` | Only if the web app is hosted on a different origin | Usually empty |

Generate secrets locally, for example `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`, and paste them straight into Vercel.

Without `MONGODB_URI` and `JWT_ACCESS_SECRET`, the site still works for guests: sign-in pages say that accounts are not available, and the admin page shows a labelled sample preview.

## 3. Vercel project settings

`vercel.json` at the repository root sets the build. In **Project → Settings → Build and Deployment**, use:

| Setting | Value |
| --- | --- |
| Framework Preset | **Other** |
| Root Directory | *(empty: the repository root)* |
| Include files outside the root directory | On |
| Install Command | `npm ci --include=dev` (override on) |
| Build Command | `npm run build` (override on) |
| Output Directory | `apps/web/dist` (override on) |
| Node.js Version | **22.x** |

If a dashboard override still says `dist`, the build fails with `STATIC_BUILD_NO_OUT_DIR`. Change it to `apps/web/dist` and redeploy **without** the build cache.

If the build fails with `Command "npm run build" exited with 1` and the log shows `vite: command not found`, development packages were not installed. That happens when `NODE_ENV=production` is set as an environment variable and the install command is plain `npm ci`. Use `npm ci --include=dev` (as `vercel.json` does), or delete the `NODE_ENV` variable. Vercel sets the right mode itself. Node.js is pinned to 22.x in `package.json`.

`vercel.json` also sets the rewrites (`/api/v1/*` → the API function, everything else that is not `/api/*` → `index.html`), the function size (`1024 MB`, `15 s`), the daily cron, the security headers and long-term caching for `/assets/*`.

Function region: Project → Settings → Functions → choose the region nearest your Atlas cluster.

## 4. GitHub

The repository is `main` on GitHub. Every push to `main` deploys to production, and every pull request gets a preview deployment. `.github/workflows/ci.yml` runs lint, all unit tests, the build and the Playwright suite (with an in-memory MongoDB) on every push.

Recommended repository settings: branch protection on `main` (CI must pass, review before merge), Dependabot alerts, and secret scanning with push protection.

## 5. After each deployment: smoke tests

Replace `<site>` with the deployment URL.

1. `curl -s https://<site>/api/v1/health` returns `"status":"ok"` and `"db":"up"`. `degraded` means the database or the JWT secret is missing or unreachable.
2. `curl -s https://<site>/api/v1/accounts` returns `{"ok":true,"data":{"available":true}}`.
3. `curl -sI https://<site>/` shows the `Content-Security-Policy` header and `Permissions-Policy: … microphone=(self) …`.
4. Open `https://<site>/movie/ddlj` and press reload: the page loads (SPA fallback).
5. Register an account. Like a song, reload, and check that it is still liked. Sign in from another browser and check that it is there too.
6. Register with an address from `ADMIN_EMAILS` and open `/admin`: you see live numbers. A normal account sees "Admin access required".
7. Ask for a password reset: the email arrives, and the link opens `/reset-password` on `PUBLIC_APP_URL`.
8. Paste `https://www.youtube.com/watch?v=dQw4w9WgXcQ` into Search and play it in the official player. With `YOUTUBE_API_KEY` set, play a catalogue song from `/movie/ddlj`.
9. In Ask SK, tap the mic in Chrome or Edge, allow the microphone, and say "next song".
10. Vercel → Project → **Cron Jobs** shows the sync. Run it once from Admin → Providers & sync, then check the run's status.

Only after these pass is the deployment verified.

The browser tests can also run against a deployment: `PW_BASE_URL=https://<site> npx playwright test` (in `apps/web`). Leave out `accounts.spec.js` until the database is configured.

**Current deployment:** Vercel project `sk-music` at <https://sk-music-plum.vercel.app>, Root Directory = repository root. Do not create separate projects for `apps/web` or `apps/api`: `apps/api` has no build step, and the API is already served by `api/v1/index.js` in this project.

## Local runs

```bash
npm ci
cp .env.example .env.local     # fill in what you have; all optional for a guest-only run
npm run dev                    # http://localhost:5173, serves /api and /api/v1 too
```

To try accounts without Atlas, run `npm run preview:accounts`. It builds the app and serves it at <http://localhost:4173> with the API on a temporary in-memory MongoDB, the same setup the e2e tests use. Data is lost when it stops, and `admin@example.test` becomes an admin on registration. `npm run dev:memory -w @sk/api` starts only the API, on port 4000.
