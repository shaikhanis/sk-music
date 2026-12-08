# SK Music Universe

**Your Music. Your Mood. Your Universe.**

SK is an AI-first music discovery and listening platform for Hindi, Bollywood, regional Indian and international listeners. This repository contains the React web app, the SK API (accounts, library, family groups, admin) and a provider-independent music engine. Status by phase: [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

> **This is a prototype.** The catalogue is metadata only, and accounts work only where the API has a database configured. Songs play **only from authorised sources**: official uploads in YouTube's embedded player, or Creative Commons audio from Jamendo. If no authorised recording is found, the song shows *Playback unavailable*; nothing is ever substituted. See [docs/PROVIDER_INTEGRATION.md](docs/PROVIDER_INTEGRATION.md) and [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md).

## Quick start

Requirements: Node.js **20.19+** (22 LTS recommended) and npm 10+.

```bash
npm install          # installs every workspace
cp .env.example .env.local   # optional: provider keys, MONGODB_URI, JWT_ACCESS_SECRET … (server-side only)
npm run dev          # http://localhost:5173 (also serves /api and /api/v1)
```

Without keys, the app still runs for guests. 163 of the 182 catalogue songs play their verified official YouTube upload in the official player; the others show *Playback unavailable* until `YOUTUBE_API_KEY` is set. A YouTube link pasted into Search also plays. To try accounts without Atlas, run `npm run preview:accounts` (a temporary in-memory database).

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server for `apps/web` |
| `npm run build` | Production build to `apps/web/dist` |
| `npm run preview` | Serves the production build on http://localhost:4173 |
| `npm run lint` | ESLint (flat config, React hooks rules) |
| `npm test` | Vitest unit and integration tests in every workspace |
| `npm run e2e` | Playwright end-to-end tests: production build + real API on an in-memory MongoDB |
| `npm run preview:accounts` | Production build with accounts on a temporary in-memory database |
| `npm run dev:api` | The API alone on http://localhost:4000 (needs `MONGODB_URI`) |

The first time you run end-to-end tests without Google Chrome installed, run `npx playwright install chromium` inside `apps/web` and set `PW_CHANNEL=` (empty) to use the bundled browser.

## What's in it

- **Listening and discovery:** Home with 14 sections, natural-language **Search** (English, Hindi, Hinglish), Explore, Singer Universe, Movie Music, albums, editorial and personal playlists, Made For You mixes and the Smart Mood Engine.
- **Free Music:** full-length Creative Commons releases from Internet Archive netlabels, which play as audio files and so can keep playing with the screen off. Each one shows its licence.
- **Charts and world music:** iTunes Store top songs for India, UAE, UK and US, plus shelves for Pakistani, Indian indie, ghazals, devotional, classical, party, K-pop, J-pop, Arabic and Latin music (Apple metadata and 30-second previews).
- **Player:** one controller over the official YouTube embed and licensed direct audio, with a mini player, full-screen player, queue, Media Session and keyboard shortcuts. Only authorised recordings play; otherwise the song shows *Playback unavailable*.
- **Accounts (when the deployment has a database):** register, sign in, password reset, devices, profile, account, audio and privacy settings, data export and account deletion. While signed in, likes, follows, playlists, history, searches and settings sync across devices. Guests keep everything on their device.
- **Family groups:** invitations by code or email, notifications, accept or decline, owner/admin/member roles, shared and collaborative playlists, activity feed, and read-only public playlist links.
- **SK AI:** tap-to-talk **voice input** in English or Hindi, typing, or the **K** key. On-device rules understand English, Hindi and Hinglish without any paid AI (moods, playlists, queue, recommendations, search, "who sings this"). OpenAI is optional and paid, so it is off in the zero-budget build. Every command is validated against a fixed schema before it runs.
- **Admin console** (admins only, enforced by the server): live analytics, users, providers and sync runs, catalogue review, audit log and feature flags.
- **Installable web app (PWA):** manifest, icons, and a service worker that opens the app shell offline. It never stores music, artwork or API answers.
- Dark and light themes, responsive from 360 to 1920 px, and route-level code splitting.

## Repository layout

```
apps/
  web/                 React 19 + Vite 8 frontend
  api/                 SK API: Express 5, MongoDB (Mongoose), Zod, Argon2id, JWT
  mobile/              Mobile app plan (README only)
packages/
  shared/              Taxonomy (moods, languages, genres, decades) and text utilities
  api-contracts/       Track / provider / assistant-command contracts and validators
  music-engine/        Demo catalogue, provider registry, search, recommendations, assistant
docs/                  Architecture, design system, testing report, limitations, plans
api/                   Vercel functions: provider lookups, and api/v1/index.js (the SK API)
test/                  Tests for the functions and the production config
vercel.json            Hosting config: build, SPA fallback, functions, cron, security headers
```

## Documentation

- [Project status](docs/PROJECT_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture and security](docs/ARCHITECTURE.md)
- [Final implementation report](docs/FINAL_IMPLEMENTATION_REPORT.md) and [final audit](docs/FINAL_UPGRADE_AUDIT.md)
- [Provider capabilities and free-tier limits](docs/PROVIDER_CAPABILITIES.md)
- [Background playback tests (phone checklist)](docs/BACKGROUND_PLAYBACK_TESTS.md)
- [SK assistant status](docs/SK_ASSISTANT_STATUS.md)
- [Provider integration: streaming, keys, licensing](docs/PROVIDER_INTEGRATION.md)
- [Deployment: GitHub, Vercel, MongoDB Atlas](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [Known limitations](docs/KNOWN-LIMITATIONS.md)
- [Design system](docs/DESIGN-SYSTEM.md)

## Content and rights

- The demo catalogue is **metadata only**: titles, credits, years and editorial tags. No audio, lyrics or official artwork is included.
- Catalogue tracks carry `playbackType: 'none'` and `rights.streaming: false`. Every track carries `rights.download: false`. The contract validator rejects any track that claims to stream without a streaming permission, and any YouTube track that carries a media URL.
- Cover art comes from Apple's catalogue (promotional use, linked to Apple Music) and artist photos from Wikimedia Commons with their licence and credit. Free releases use the release's own image on archive.org. Anything else gets artwork generated by SK from a seed.
- Credits that could not be verified are left blank instead of guessed. The admin console lists them.
- SK never extracts audio from YouTube or any other service, never hides the YouTube player while it plays, and never bypasses DRM. Each provider's licensing requirements are listed in the provider registry and in [docs/PROVIDER_INTEGRATION.md](docs/PROVIDER_INTEGRATION.md).
