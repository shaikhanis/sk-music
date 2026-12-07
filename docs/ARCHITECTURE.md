# Architecture

## Principles

1. **Provider-independent.** UI components never know where music comes from. Each source registers a descriptor in the provider registry that declares what it can do: search, metadata, artwork, playback type, download and lyrics. The player and pages read those capabilities.
2. **Honest by construction.** Rights live in the data contract, not in UI copy. A track that claims to be streamable without a streaming licence fails validation.
3. **One playback service.** Exactly one module owns playback timing, the audio graph and Media Session. Redux holds intent (queue, play/pause, volume), and the service turns intent into sound.
4. **Explicit personalisation.** Mixes come from things the listener chose to do (likes, follows, mood choices) and from history only while that setting is on. Nothing is inferred about the listener.

## Packages

```
@sk/shared ──▶ @sk/api-contracts ──▶ @sk/music-engine ──┬──▶ @sk/web  (React app)
                                                          └──▶ @sk/api  (Express API)
```

### `@sk/shared`
- **Taxonomy:** 14 moods (with Hinglish and Devanagari aliases), 11 languages (with native script), 12 genres, 8 decades (each with a visual tone) and energy levels.
- **Text utilities:** Unicode-aware `normalize`, `slugify`, durations, `editDistance`, a deterministic `hashString` and `seededRandom`, and `initials`.

### `@sk/api-contracts`
- `validateTrack`, `validateProvider` and `validateCommand`, plus `ok()` and `fail()` envelopes.
- The assistant command schema whitelists intents and parameters: query ≤ 200 characters, name ≤ 80, volume 0–1, repeat modes. The server's OpenAI interpreter must satisfy the same contract, and the client validates its answers again.

### `@sk/music-engine`
`createMusicEngine()` returns `{ registry, catalogue, search, suggest, parseQuery, recommend, parseCommand, resolvePlay }`.

| Module | Responsibility |
| --- | --- |
| `providers/registry.js` | The capability registry. `DEMO_PROVIDER` is active. `PLANNED_PROVIDERS` (Jamendo, YouTube official embed, personal uploads, licensed partner) carry their requirements and compliance notes. |
| `providers/demo/data/*` | The demo catalogue as compact row tuples: 182 tracks, 93 films, 30 studio albums, 199 credited people, 26 featured artist profiles and 7 editorial playlists. |
| `catalogue/createCatalogue.js` | Normalises rows into tracks, artists, movies, albums and playlists, and derives relationships (film composers, singers, lyricists, collaborators, related films, per-artist years, languages and genres) from credits. |
| `search/queryParser.js` | Turns free text into entities (artist, film), years, decade, mood, language and genre, and strips filler words in English, Hindi and Hinglish. |
| `search/searchEngine.js` | Scored search with mood neighbours, decade widening for sparse years, an exact-entity top result, did-you-mean (edit distance) and suggestions. |
| `recommend/recommend.js` | `similarTracks`, `artistRadio`, `moodMix`, `hiddenGems`, `madeForYou`, `becauseYouLiked`. |
| `assistant/intentParser.js` | Rule-based intent parsing for English, Hindi and Hinglish. Its output is validated by `validateCommand`. |
| `assistant/transliterate.js` | Devanagari → Hinglish transliteration, so Hindi voice requests can match catalogue names. |
| `assistant/resolvePlay.js` | Decides between playing now, asking a clarifying question (for example two versions of a song, or "tum"), and offering suggestions. |

## Web app (`apps/web`)

```
src/
  app/            store (with the account-sync middleware), persistence, router (lazy routes)
  features/       Redux slices: player, library, settings, ui, family (guest demo), assistant, admin
                  (flags), streams, playback, auth; auth/accountSync.js
  services/       api/client.js (SK API client); engine singleton; streams/; playback/
  hooks/          useTrackActions, usePlayback, useNotifications, useGlobalShortcuts, useDocumentTitle
  components/     ui/, layout/, player/, media/, artwork/, search/, assistant/, library/
  pages/          one folder per route (auth, settings/*, notifications, family, admin, …)
```

### Guests and accounts

The app works fully as a **guest**: the library lives in this browser's localStorage. When the deployment has the SK API and a database (`GET /api/v1/accounts` → `available: true`), people can create an account.

- **Session:** on load, `bootstrapAuth` asks `/accounts`, then `POST /auth/refresh`. The refresh token is an httpOnly cookie that JavaScript cannot read. The 15-minute access token is kept **in memory only** (never in storage). A 401 triggers one shared refresh and one retry.
- **Sync (`features/auth/accountSync.js`):** an RTK listener middleware. Components dispatch the same library actions as before; while signed in, the listener mirrors each change to the API (likes, follows, saved albums and films, playlists and their order, history, searches and settings). The UI updates instantly. If a save fails, a toast explains it and the account is re-loaded, so local state never drifts from the server.
- **Playlists created while signed in** keep their local id for the session; API calls wait for the server id. A reload loads server ids.
- **Signing in** loads the account. The device's guest library is copied into the account **only if the listener ticks the box** (off by default). While signed in, the account's library is **not** written to localStorage. Signing out restores the device's own guest library.
- **Permissions** for shared playlists (`isOwner`, `canEdit`) come from the server; the UI hides actions the server would refuse anyway.

### Voice and assistant

- **Voice (tap to talk):** `useSpeechRecognition` wraps the browser's Web Speech API (`en-IN` or `hi-IN`, chosen in Settings → Audio). First use shows a consent notice explaining that the browser's speech service (Google for Chrome, Microsoft for Edge) turns the audio into text; SK never receives audio. States: listening (with live transcript), understanding, error (permission blocked, no speech, no microphone, network), unsupported browser.
- **Interpretation:** on-device rules by default. If the "Server AI interpretation" flag is on and the server reports `ai: openai`, the text goes to `POST /api/v1/ai/interpret`. The server asks OpenAI for one command in a strict JSON schema, validates it, and falls back to the rules. The client validates the answer **again** with `validateCommand` before running it, and only fixed, pre-written handlers can run.
- Hindi (Devanagari) names in a request are transliterated before searching the Latin-script catalogue.

### Playback service

Unchanged from Phase 2: one controller over the `youtube_embed` and `direct_audio` adapters, with generation tokens. See [PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md). The "Play the next song automatically" setting stops playback at the end of each song when off.

### Routing and code splitting

- `createBrowserRouter` with an `AppShell` layout. Every page is `React.lazy`. Settings has nested routes (`/settings`, `/settings/account`, `/settings/audio`, `/settings/privacy`).
- Vendor code is split into `react`, `state-router` and `catalogue` chunks. The entry chunk is 106 kB (34 kB gzip).

## API (`apps/api`)

Express 5 on Node.js, MongoDB through Mongoose 9, Zod 4 validation.

```
src/
  app.js          createApp(): security middleware, public routes, database gate, account routes
  config/env.js   validated configuration; integrations switch off cleanly when unconfigured
  models/         User, Session, PasswordReset, LibraryItem, ListeningHistory, SearchHistory,
                  Playlist, Family, FamilyMember, Invitation, FamilyActivity, Notification,
                  AuditLog, CatalogueTrack, SyncRun
  routes/         health, accounts, music, providers, ai, auth, users, library, history,
                  playlists, family, notifications, admin, jobs
  services/       passwords (Argon2id), tokens (JWT), sessions (rotation), email (Resend),
                  audit, notify, catalogue (snapshots), ai (OpenAI + rules)
  middleware/     auth, validate, security (operator-key rejection, CSRF origin check),
                  rate limits, errors, request context
  jobs/           syncReleases (daily new-release sync)
```

The same `createApp()` runs as:
- the **Vercel function** `api/v1/index.js` (`vercel.json` rewrites `/api/v1/*` to it);
- the **Vite dev and preview servers**, through `apps/web/vite/apiPlugin.js`;
- a **standalone server**: `npm run start -w @sk/api` (port 4000).

| Route group | What it does | Access |
| --- | --- | --- |
| `GET /health` | Database ping and configuration (booleans only) | Public |
| `GET /accounts` | Whether accounts work in this deployment | Public |
| `/music/*`, `/providers`, `/ai/*` | Catalogue search, provider status, assistant interpretation | Public (rate-limited) |
| `/auth/*` | Register, login, refresh, logout, forgot and reset password, sessions/devices | Mixed |
| `/users/me*` | Profile, settings, password change, **data export**, **account deletion** | Signed in |
| `/library*`, `/history*` | Likes, follows, saved albums and films, guest import, play and search history | Signed in |
| `/playlists*` | CRUD, track order, duplicate, family sharing, public share links | Owner / family / public link |
| `/family*` | Groups, invitations (code or email), accept/decline, roles, leave/remove, delete | Family roles |
| `/notifications*` | List, read, delete | Signed in |
| `/admin/*` | Stats, users, audit log, providers and sync runs, catalogue review | **admin role** |
| `/jobs/*` | Scheduled sync | `Bearer CRON_SECRET` |

### Data model notes

- **Library** items are `(userId, kind, refId)` with a unique index; kinds are track, album, artist and movie.
- **Listening history** expires after 365 days and **search history** after 90 days (TTL indexes).
- **Playlists** hold up to 1,000 track ids. Visibility is `private`, `family` or `public` (read-only share link with a random `shareId`). Collaborative family playlists can be edited by every member; family admins can always edit.
- **Families** have up to 12 members, with roles owner, admin and member. A person belongs to one family. Invitation codes are random (`XXXXX-XXXXX`), stored only as SHA-256 hashes, expire after 7 days, and can be tied to an email address.
- **Provider track snapshots** (`CatalogueTrack`) are re-validated with `validateTrack` before they are stored.

## Security posture

| Area | Control |
| --- | --- |
| Passwords | Argon2id (19 MiB, 2 iterations). Policy: 10–128 characters, letters plus numbers or symbols. Unknown emails take as long to reject as wrong passwords. |
| Lockout | 5 failed logins lock the account for 15 minutes (audited). |
| Tokens | HS256 access token, 15 min, issuer and audience checked, session checked on every request (so logout and revocation take effect at once). Refresh token: 256-bit random, stored as a SHA-256 hash, rotated on every use; reuse of an old token revokes the session (audited). |
| Cookies | `sk_rt`: httpOnly, `SameSite=Strict`, path `/api/v1/auth`, `Secure` in production. |
| CSRF | Cookie-authenticated endpoints (refresh, logout) check the `Origin`. All other endpoints need a bearer token, which browsers never attach by themselves. |
| Password reset | Same answer whether or not the account exists. One-time 30-minute token, stored hashed. The link is built from `PUBLIC_APP_URL`, never from the request's Host header. A reset signs out every device. |
| Injection | Zod `.strict()` schemas on every body, query and parameter. Keys starting with `$`, containing `.`, or named `__proto__`/`constructor`/`prototype` are rejected. User search terms are regex-escaped. |
| Authorisation | Role and ownership checks on the server for every route. Admins cannot change their own role or status, and the last admin cannot be demoted. Private playlists answer 404, not 403. |
| Rate limits | General 240/min, auth 30/15 min, password reset 8/hour, AI 20/min per IP. In-memory: per function instance on Vercel (see KNOWN-LIMITATIONS). |
| Headers | API: helmet with `default-src 'none'`, `Cache-Control: no-store`. Site: strict CSP, HSTS, `nosniff`, `Referrer-Policy`, COOP, `Permissions-Policy` with camera off and microphone limited to this site (voice input). |
| Privacy (DPDP Act) | Emails are masked in the admin console and in logs. Data export and account deletion (with cascade) are self-service. Sessions store a browser/OS label only, never an IP address. Guest data never leaves the browser. |
| Secrets | Only server-side environment variables; none in the bundle or the repository. Configuration endpoints report booleans only. |
| Errors | Consistent `{ ok, data }` / `{ ok: false, error: { code, message, details } }`. Stack traces and driver messages never reach the client. |
