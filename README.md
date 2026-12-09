# SK Music Universe

**Your Music. Your Mood. Your Universe.**

SK is an AI-first music discovery and listening platform for Hindi, Bollywood, regional Indian and international listeners. This repository contains the React web app, the SK API (accounts, library, family groups, admin) and a provider-independent music engine. Status by phase: [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

> **This is a prototype.** The catalogue is metadata only, and accounts work only where the API has a database configured. Tap any song and SK finds the full song, **only from authorised sources**, in this order: free licensed full-length audio (Jamendo, Audius, Internet Archive netlabels; tagged **Ad-free**), a verified official upload, then YouTube's official embedded player on the same page (YouTube's own ads may play). Only if none can play does Apple's 30-second preview play, labelled **Preview**. A video that refuses to embed is skipped to the next song; nothing ever opens a new tab and nothing is ever substituted. See [docs/PROVIDER_INTEGRATION.md](docs/PROVIDER_INTEGRATION.md) and [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md).

## Quick start

Requirements: Node.js **20.19+** (22 LTS recommended) and npm 10+.

```bash
npm install          # installs every workspace
cp .env.example .env.local   # optional: provider keys, MONGODB_URI, JWT_ACCESS_SECRET … (server-side only)
npm run dev          # http://localhost:5173 (also serves /api and /api/v1)
```

Without keys, the app still runs for guests. 163 of the 182 catalogue songs play their verified official YouTube upload in the official player, free sources (Internet Archive, Audius) play ad-free, and a YouTube link pasted into Search also plays. Other songs need `YOUTUBE_API_KEY` to play in full; until then they play the labelled 30-second preview. Setup status is shown only in the admin console (Admin › Providers). To try accounts without Atlas, run `npm run preview:accounts` (a temporary in-memory database).

### Try it on your phone

- **Same Wi-Fi:** run `npm run dev -w @sk/web -- --host` (or `npm run build && npm run preview -w @sk/web -- --host`) and open the `Network:` address it prints (for example `http://192.168.1.20:5173`) on the phone. Voice input needs HTTPS, so use a preview deployment for the mic.
- **Vercel preview:** push the branch; Vercel builds a preview URL for every push (HTTPS, mic and install work). Add the same environment variables for *Preview*.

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
| `npm run seed:catalogue -- --dry-run` | Plans a catalogue expansion (Apple metadata + offline YouTube verification); drop `--dry-run` to run it |

The first time you run end-to-end tests without Google Chrome installed, run `npx playwright install chromium` inside `apps/web` and set `PW_CHANNEL=` (empty) to use the bundled browser.

## Environment variables

All are server-side only (`.env.local` in the repository root, or Vercel → Settings → Environment Variables). Never put a secret in a `VITE_` variable. Full list: [.env.example](.env.example).

| Name | Needed for | Without it |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Finding any song on YouTube (search and the "play anything" fallback) | Catalogue, free sources and pasted links still play; other songs play the labelled preview |
| `JAMENDO_CLIENT_ID` | Creative Commons songs from Jamendo (ad-free) | Jamendo is skipped |
| `MONGODB_URI` (optional) | Accounts; also the shared YouTube lookup cache and daily quota counter | Guest mode; caches stay in each server's memory |
| `YOUTUBE_DAILY_QUOTA` (optional) | Your daily YouTube quota if Google raised it | 10,000 units (about 99 searches a day) |

Audius and the Internet Archive need no key.

## How to get free API keys

None of these needs a card or costs anything.

1. **YouTube Data API key** (10,000 units a day, about 99 new song searches; every found song is cached on the server and the device for 30 days, YouTube's limit, then looked up again):
   1. Open https://console.cloud.google.com/ and create a project.
   2. *APIs & Services → Library →* **YouTube Data API v3** → *Enable*.
   3. *Credentials → Create credentials → API key*. Then *Edit API key → API restrictions → Restrict key →* YouTube Data API v3.
   4. Put it in `.env.local` as `YOUTUBE_API_KEY=…` and restart `npm run dev`; on Vercel add it for Production and Preview, then redeploy.
2. **Jamendo client ID** (non-commercial use): sign in at https://devportal.jamendo.com, create an app, and copy the *Client ID* into `JAMENDO_CLIENT_ID`.
3. **MongoDB (optional):** create a free M0 cluster at https://www.mongodb.com/atlas, add a database user with access to this database only, and copy the connection string into `MONGODB_URI`.

Never paste a key into a chat, an issue or a commit. Admin › Providers shows which providers are connected (yes/no only).

## What's in it

- **Listening and discovery:** a Spotify-style, mobile-first Home: greeting, quick-play chips and at most six shelves (Continue listening, Made for your mood, New releases, Free & Ad-free, Best of the year) plus *Browse all*. **Search** with recent searches, mood/singer/movie/hero chips, results grouped as Songs, Artists and Movies, and a *Free & Ad-free* filter (English, Hindi, Hinglish). Explore, Singer Universe, Movie Music, albums, playlists, Made For You mixes and the Smart Mood Engine.
- **Browse:** Singers, Movies, Heroes & heroines, Moods, Bollywood Best of Year (2000–2026), Romantic, Party, Punjabi, Pakistani, South hits, Old classics, Ghazals and Devotional (Explore → Browse). Tap a row to play it; one overflow menu holds Play next, Add to queue, Add to playlist, Like and Go to artist. Free songs are tagged **Ad-free** and previews **Preview**; YouTube is mentioned only in the song details.
- **Free Music:** full-length Creative Commons releases from Internet Archive netlabels, which play as audio files and so can keep playing with the screen off. Each one shows its licence.
- **Charts and world music:** iTunes Store top songs for India, UAE, UK and US, plus shelves for Pakistani, Indian indie, ghazals, devotional, classical, party, K-pop, J-pop, Arabic and Latin music (Apple metadata and 30-second previews).
- **Player:** one controller over the official YouTube embed and licensed direct audio. Mini player above the four tabs (Home, Search, Library, SK AI); a **Now Playing** sheet (swipe down or Back to close) with the 16:9 video above the controls; when it is closed, YouTube songs stay visible in a floating video card you can drag to a corner. Queue, Media Session, keyboard shortcuts, resume when you return to the tab. Only authorised recordings play; a song that can't play is skipped with a short message.
- **Accounts (when the deployment has a database):** register, sign in, password reset, devices, profile, account, audio and privacy settings, data export and account deletion. While signed in, likes, follows, playlists, history, searches and settings sync across devices. Guests keep everything on their device.
- **Family groups:** invitations by code or email, notifications, accept or decline, owner/admin/member roles, shared and collaborative playlists, activity feed, and read-only public playlist links.
- **SK AI:** an Alexa-style voice assistant: tap to talk, or optional hands-free "Hey SK" / "SK suno" while the tab is open, with spoken replies and a "SK heard" transcript chip. It plays, pauses, seeks, restarts, queues, navigates and answers "who sings this", in English, Hindi and Hinglish ("Kesariya chalao", "awaaz kam karo"); misheard names get a "Did you say …?" check. Typing and the **K** key always work. On-device rules understand English, Hindi and Hinglish without any paid AI (moods, playlists, queue, recommendations, search, "who sings this"). OpenAI is optional and paid, so it is off in the zero-budget build. Every command is validated against a fixed schema before it runs.
- **Admin console** (admins only, enforced by the server): live analytics, users, providers and sync runs, catalogue review, audit log and feature flags.
- **Installable web app (PWA):** manifest, icons, and a service worker that opens the app shell offline. It never stores music, artwork or API answers.
- Dark by default (light theme in Settings), one accent colour, 44px touch targets, reduced-motion support, safe-area insets, responsive from 360 to 1920 px, route-level code splitting, skeletons and lazy-loaded shelves, assistant and hands-free code.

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
