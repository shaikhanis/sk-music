# SK Music Universe

**Your Music. Your Mood. Your Universe.**

SK is an AI-first music discovery and listening platform for Hindi, Bollywood, regional Indian and international listeners. This repository contains **Phase 1**: a complete, static React frontend running on a local demo catalogue, plus a provider-independent music engine that later phases plug real data sources into.

> **This is a prototype.** The catalogue is metadata only and there are no real accounts. Songs play **only from authorised sources**: official uploads in YouTube's embedded player, or Creative Commons audio from Jamendo. If no authorised recording is found, the song shows *Playback unavailable*; nothing is ever substituted. See [docs/STREAMING.md](docs/STREAMING.md) and [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md).

## Quick start

Requirements: Node.js **20.19+** (22 LTS recommended) and npm 10+.

```bash
npm install          # installs every workspace
cp .env.example .env.local   # optional: add YOUTUBE_API_KEY / JAMENDO_CLIENT_ID (server-side only)
npm run dev          # http://localhost:5173 (also serves /api/*)
```

Without keys, the app still runs. Catalogue songs show *Playback unavailable*, and a YouTube link pasted into Search plays in the official player.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server for `apps/web` |
| `npm run build` | Production build to `apps/web/dist` |
| `npm run preview` | Serves the production build on http://localhost:4173 |
| `npm run lint` | ESLint (flat config, React hooks rules) |
| `npm test` | Vitest unit and integration tests in every workspace |
| `npm run e2e` | Playwright end-to-end tests against the production build |

The first time you run end-to-end tests without Google Chrome installed, run `npx playwright install chromium` inside `apps/web` and set `PW_CHANNEL=` (empty) to use the bundled browser.

## What's in Phase 1

- **Home** with 14 sections: welcome hero with the SK AI orb, Continue Listening, Mood, Made For You, Trending, Latest, Singer Universe, Movie Music, Decades, Moods, Languages, Genres, Hidden Gems and SK Recommendations.
- **Search** that understands natural language ("old Kishore Kumar hits", "arijit ke sad songs", "best Hindi songs from 1990"), with typo suggestions and filters.
- **Explore**, plus collection pages for moods, languages, decades and genres. Each decade has its own visual style.
- **Singer Universe** (artist pages with timeline, collaborators and similar artists) and **Movie Music Universe** (film pages with music credits, singers and related films).
- **Albums, editorial playlists, user playlists** (create, edit, reorder, delete, share link) and generated **Made For You** mixes.
- **Library**, **Liked Songs** and **History**. History is recorded only while that setting is on.
- **Family Music Room** with owner, editor and listener roles, shared playlists, demo invite codes and an activity feed.
- **SK AI assistant**: a rule-based English, Hindi and Hinglish command parser. Every command is validated against a strict schema before it runs.
- **Smart Mood Engine**: mixes built from mood, language, energy, era and length that you choose yourself.
- **Player**: one global controller over the official YouTube embed and licensed direct audio. Includes a docked mini player, a full-screen player, a queue drawer, provider badges ("YouTube" or "Licensed audio"), keyboard shortcuts and the Media Session API.
- **Login and Register forms** that validate input but clearly state that no account exists yet; nothing is sent or stored.
- **Profile**, **Settings** (theme, reduced motion, YouTube player on/off with provider status, privacy, reset) and an **Admin console** (providers, catalogue health, moderation, feature flags, sample data clearly marked).
- Dark theme by default, a light theme, responsive layouts from 360 to 1920px, and route-level code splitting.

## Repository layout

```
apps/
  web/                 React 19 + Vite 8 frontend (this phase)
  api/                 Phase 2 backend — plan only (README)
  mobile/              Later-phase mobile app — plan only (README)
packages/
  shared/              Taxonomy (moods, languages, genres, decades) and text utilities
  api-contracts/       Track / provider / assistant-command contracts and validators
  music-engine/        Demo catalogue, provider registry, search, recommendations, assistant
docs/                  Architecture, design system, testing report, limitations, plans
api/                   Serverless functions (Vercel): provider search and lookups; keys stay server-side
test/                  Tests for the serverless functions
vercel.json            Hosting config: build, SPA fallback, /api functions, security headers
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Hybrid streaming: providers, keys, licensing](docs/STREAMING.md)
- [Design system](docs/DESIGN-SYSTEM.md)
- [Testing report](docs/TESTING-REPORT.md)
- [Known limitations](docs/KNOWN-LIMITATIONS.md)
- [Phase 2 plan](docs/PHASE-2-PLAN.md)
- [Deploying: GitHub and Vercel](docs/DEPLOYMENT.md)

## Content and rights

- The demo catalogue is **metadata only**: titles, credits, years and editorial tags. No audio, lyrics or official artwork is included.
- Catalogue tracks carry `playbackType: 'none'` and `rights.streaming: false`. Every track carries `rights.download: false`. The contract validator rejects any track that claims to stream without a streaming permission, and any YouTube track that carries a media URL.
- Artwork, portraits and posters are generated by SK from a seed. They never reproduce real covers or photos.
- Credits that could not be verified are left blank instead of guessed. The admin console lists them.
- SK never extracts audio from YouTube or any other service, never hides the YouTube player while it plays, and never bypasses DRM. Each provider's licensing requirements are listed in the provider registry and in [docs/STREAMING.md](docs/STREAMING.md).
