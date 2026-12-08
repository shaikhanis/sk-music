# SK Music — Upgrade report

**Date:** 2026-12-08 · **Branch:** `feature/sk-music-premium-upgrade` (from `main` at `4e200e3`) · **Audit:** [UPGRADE_AUDIT.md](UPGRADE_AUDIT.md)

Each item has one of five statuses:

| Status | Meaning |
| --- | --- |
| **COMPLETE AND VERIFIED** | Built, and checked by an automated test or by looking at the running app. The evidence is named. |
| **NEEDS CREDENTIALS** | Built, but it only works once the owner sets a server-side key. |
| **NEEDS REAL-DEVICE TESTING** | Built, but its real behaviour can only be confirmed on a phone (screen lock, microphone, speakers). |
| **BLOCKED** | Cannot be done or checked from here, for a reason outside the code. |
| **NOT IMPLEMENTED** | Not built in this round. The reason is given. |

## Summary

- **Every song can now play something legal.** Songs without a full-length source play Apple's official 30-second preview, labelled as a preview and linked to the full song on Apple Music. Full-length playback of any song still needs `YOUTUBE_API_KEY`.
- **Discovery beyond the 182 catalogue songs:** about 30 live shelves (Bollywood, Coke Studio Pakistan, PSL, sufi, Pakistani rock and pop, nine Indian languages and international genres), Apple search results under SK's own, and pages for any Apple artist or album.
- **Real artwork:** official Apple cover art, and freely licensed Wikipedia photos and biographies with credits, in place of the monograms.
- **Redesign:** a calmer shell, the sidebar from the brief, a Now Playing panel on wide screens, a compact home page, no idle player bar, and a phone layout that fits from 360 px.
- **SK assistant:** follow-up questions, "play number 2", "what's playing", a real stop, spoken replies, and an opt-in "Hey SK" hands-free mode while the tab is open.
- **Admin:** live provider health checks.
- **Not done:** a native app, full-length audio with the screen off, and lyrics. The reasons are in each section.

## 1. Defects from the audit

| # | Defect | Status | Evidence |
| --- | --- | --- | --- |
| B1 | Songs outside the 163 curated uploads were unplayable | **NEEDS CREDENTIALS** for full length (`YOUTUBE_API_KEY`). Until then they play a labelled 30 s Apple preview: **COMPLETE AND VERIFIED** | `sourceResolver.test.js` (preview fallback, settings); e2e `discovery.spec.js` "a catalogue song with no full-length source plays Apple's preview" |
| B2 | Accounts, family and admin are off on the live site | **NEEDS CREDENTIALS** (`MONGODB_URI`, `JWT_ACCESS_SECRET`, `PUBLIC_APP_URL`, `ADMIN_EMAILS`, `CRON_SECRET`) | Code unchanged and passing: e2e `accounts.spec.js` 6/6 against a real in-memory MongoDB |
| B3 | No audio with the screen off | Previews are plain audio with Media Session, so they can keep playing: **NEEDS REAL-DEVICE TESTING**. Full-length songs with the screen off: **BLOCKED** (YouTube requires a visible player; no free licence for full-length audio) | Settings › Audio "Prefer audio that keeps playing with the screen off" puts the preview first |
| B4 | Lock-screen progress missing | Position state is now reported for direct audio. Code **COMPLETE AND VERIFIED** (`mediaSession.test.js`: clamping, unknown duration, unsupported browsers). The lock-screen display: **NEEDS REAL-DEVICE TESTING** | |
| B5 | The assistant could not answer follow-ups | **COMPLETE AND VERIFIED** | `assistant.test.js` (16), `routes.test.jsx`, e2e "play number 2" and "a bare artist request gets a follow-up question" |
| B6 | "Stop" only paused | **COMPLETE AND VERIFIED**: stop clears the player; "gaana band karo" and "गाना बंद करो" work too | `assistant.test.js` |

## 2. Phase by phase

### Phase 1: Audit — COMPLETE AND VERIFIED

[UPGRADE_AUDIT.md](UPGRADE_AUDIT.md), with baseline lint, tests, build, end-to-end and live checks.

### Phase 2: Bugs — see §1

### Phase 3: Design system — COMPLETE AND VERIFIED

Calmer charcoal surfaces with one accent, fewer gradients and glows, smaller radii, and an `.sk-sr-only` utility. Checked by screenshots at 1440 and 390 px, and by `responsive.spec.js` (no horizontal overflow on 16 pages at 10 widths from 360 to 1920 px).

### Phase 4: Desktop and mobile redesign — COMPLETE AND VERIFIED

| Item | Status |
| --- | --- |
| Sidebar: Home, Search, Explore, New Releases, Made For You · Artists, Albums, Movie Music, Pakistani, Indian, Regional, International · My Library, Liked, My Playlists, History, Family · SK AI | Done. Every route renders in `routes.test.jsx` and `smoke.spec.js` |
| Right panel (≥ 1280 px): now playing, source, next in queue, about the artist, lyrics note | Done; can be hidden from the player bar. e2e `discovery.spec.js` checks its source and lyrics text |
| Compact home: greeting, Talk to SK, mood chips, shelves, regions | Done; screenshots |
| Bottom player shown only when something is playing | Done |
| Phone: bottom tabs, mini-player, full-screen player | Done. `mobile.spec.js` (Pixel 7) and `discovery.spec.js` at 360 px: the full-screen player fits (an overflowing glow animation was found and fixed) |
| Tablet | Covered by `responsive.spec.js` at 768 and 1024 px |

### Phase 5: Artwork and photos

| Item | Status |
| --- | --- |
| Artist photos (Wikipedia, free licences only) with credit and licence | **COMPLETE AND VERIFIED**: 125 artists have a photo, checked on screen (for example a CC0 Wikimedia photo on an artist page) |
| Artist biographies (Wikipedia extract, CC BY-SA, linked) | **COMPLETE AND VERIFIED**: 169 of 199 people |
| Official cover art for catalogue songs and films (Apple) | Built: 157 of 182 songs and 90 of 93 films matched, and a spot check of 12 random matches found all 12 correct. **BLOCKED on this machine**: the office DNS filter blocks `*.mzstatic.com`, so covers fall back to SK's generated art here. They need a look on the preview from an ordinary network. |
| Fallback when an image fails | Generated artwork, never a broken image (the e2e tests ignore the filtered host's failed loads) |

### Phase 6: Discovery — COMPLETE AND VERIFIED, with limits

- About 30 editorial shelves filled live from Apple (iTunes Search API), on the region pages (Indian, Pakistani, Regional, International, New Releases), Albums and Home. Coke Studio and PSL shelves filter out unrelated albums.
- Search adds "More songs, artists and albums" from Apple under SK's results, de-duplicated against them.
- Artist and album pages exist for any Apple id: `/discover/artist/:id`, `/discover/album/:id`.
- Settings › Audio picks the discovery country (India, Pakistan, UAE, UK, US).
- Caching: 12 h on the server and the CDN (search 6 h). Shelves load only when scrolled into view.
- **Limits:** Apple allows about 20 requests a minute per IP, which caching keeps clear of. There is no infinite scroll: search shows up to 40, shelves up to 24.
- Evidence: unit tests `discovery.test.js` (19) and `test/discover.test.js` (7); e2e `discovery.spec.js` with recorded Apple data; live API calls during development.

### Phase 7: Authorised providers only — COMPLETE AND VERIFIED

Sources: official YouTube embeds, Jamendo (needs a key), Apple previews and Apple metadata, and Wikipedia. Nothing is scraped. There are no unofficial audio URLs, and one song is never played in place of another: the preview is looked up by the same title and artist, and when Apple has no match the song says *Playback unavailable*. Previews can be turned off (Settings › Audio). The production CSP names each new host, and its test fails if the app needs more.

### Phase 8: Global player

| Item | Status |
| --- | --- |
| One active source at a time; honest states (loading, buffering, preview, unavailable) | **COMPLETE AND VERIFIED** (`controller.test.js`, `playback.spec.js`) |
| Preview badge in the dock, the full-screen player and the panel | **COMPLETE AND VERIFIED** (`discovery.spec.js`) |
| Media Session metadata, actions and position | Code verified (`mediaSession.test.js`); lock screen **NEEDS REAL-DEVICE TESTING** |
| Fades | A short fade-in for direct audio only. **NOT IMPLEMENTED:** crossfade between songs (it would need two audio elements playing at once, which breaks the one-source rule), and fades on YouTube (its player offers no smooth volume control) |

### Phase 9: SK assistant — COMPLETE AND VERIFIED

- Remembers the conversation: it asks which mood after "play Arijit Singh" and offers quick replies.
- Numbered answers: "play number 2", "the second one", "pehla wala".
- Also understands "what's playing", "add it to favourites", "something similar" and "stop".
- Works in English, Hindi (Devanagari) and Hinglish. A text box is always there.
- Spoken replies use the browser's voices; they are on by default for voice requests and can be switched off. A new request, or the Stop speaking button, cuts a reply off.
- Evidence: `assistant.test.js` (16), `voice.test.jsx`, `routes.test.jsx`; e2e `voice.spec.js` and `discovery.spec.js`.
- How the spoken voice sounds on a real phone: **NEEDS REAL-DEVICE TESTING**.

### Phase 10: Wake word

Details: [VOICE_AND_WAKE_WORD.md](VOICE_AND_WAKE_WORD.md).

| Item | Status |
| --- | --- |
| "Hey SK" hands-free while the tab is open and visible. Opt-in, after microphone consent; a visible indicator; stops when the tab is hidden | Logic **COMPLETE AND VERIFIED** (`handsFree.test.js`, 10 tests). With a real microphone: **NEEDS REAL-DEVICE TESTING** |
| Wake word with the screen off or the app in the background | **NOT IMPLEMENTED.** Browsers do not allow it. It needs a native Android foreground service and a wake-word engine licence (for example Picovoice), and iOS does not allow it for third-party apps |

### Phase 11: Background playback and native app

- Web: previews are background-capable audio (see B3). YouTube songs cannot play hidden, by YouTube's terms.
- Native Android/iOS app: **NOT IMPLEMENTED.** It needs store accounts, a licensed full-length audio source and real devices to be worth building. The plan and prerequisites are in [apps/mobile/README.md](../apps/mobile/README.md).

### Phase 12: Accounts, playlists and recommendations

- Accounts, playlists and family were already built and still pass, but are off on the live site: **NEEDS CREDENTIALS** (B2). A My Playlists page was added.
- Recommendations are labelled by source:
  - **Editorial:** the shelves.
  - **Algorithmic:** Made For You, which mixes the listener's history and likes on the device.
- No AI-generated recommendations exist, so none are labelled "AI".

### Phase 13: Admin — COMPLETE AND VERIFIED

Admin › Providers checks each provider live: YouTube, Jamendo, Apple and Wikipedia (the database already has its own health check). It shows status, latency and "not configured", and never shows a key. Results are cached for 5 minutes so the page cannot drain the YouTube quota. Unit-tested; the admin page renders in the smoke tests. Shown with live data only once accounts are configured (B2).

### Phase 14: Tests

See §3 and [TESTING.md](TESTING.md).

### Phase 15: Deployment

See §4.

## 3. Test results

| Check | Before (main) | After (this branch) |
| --- | --- | --- |
| Lint | Pass | **Pass**, 0 errors, 0 warnings |
| Unit and integration | 240 | **Pass**: 311 in 26 files (web 134, api 47, music-engine 98, api-contracts 8, root 24) |
| Build | Pass | **Pass**; `artistBios` loads on its own, so the catalogue chunk fell from 328 kB to 187 kB |
| End-to-end (real build, real API, in-memory MongoDB, Chrome) | 81 / 81 | **82 of 87** in one full run (10.5 min). The 5 that failed were timeouts: 4 ran while a unit-test run loaded the same machine, and 1 waited on a live YouTube lookup. **All 5 passed when run again on their own** (no code change), so every test has passed, but not all in one run |

## 4. Deployment

| Step | Status |
| --- | --- |
| Branch `feature/sk-music-premium-upgrade` pushed to GitHub (commit `bd193ba`) | Done |
| Vercel preview build | **Succeeded** ("Deployment has completed", reported by Vercel on the commit). The build log is on the Vercel dashboard: Project sk-music → Deployments |
| Checks on the preview itself (pages, `/api/discover/shelf`, `/api/health/providers`, cover art, a preview playing) | **BLOCKED** from here: the preview's address is long, so Vercel shortens it with a hash, and finding it needs the owner's Vercel login. Previews may also be behind Vercel's login (deployment protection). The owner should open the preview from the dashboard and check the list in §5 |
| Production | **Not changed**, as the brief requires until the preview is verified |

Production (`main`, <https://sk-music-plum.vercel.app>) is unchanged. Merging to `main` is the owner's decision, after checking the preview.

## 5. What the owner needs to do

1. **Look at the preview** from a normal network (not the office network, which blocks Apple's artwork). Open it from Vercel → sk-music → Deployments → the `feature/sk-music-premium-upgrade` build. Check:
   - covers on Home and the Pakistani page;
   - a song playing as a labelled preview;
   - `/api/health/providers` answers;
   - Admin › Providers once accounts are set up.

   Or send the preview address to SK's developer, who can run the browser test suite against it (`PW_BASE_URL=<preview> npx playwright test`).
2. **Set the server keys in Vercel** (Project → Settings → Environment Variables). Never commit them:
   - `YOUTUBE_API_KEY`: full-length playback of any song, and release sync.
   - `MONGODB_URI`, `JWT_ACCESS_SECRET`, `PUBLIC_APP_URL`, `ADMIN_EMAILS`, `CRON_SECRET`: accounts, family and admin.
   - Optional: `JAMENDO_CLIENT_ID`, `OPENAI_API_KEY`, `RESEND_API_KEY` and `EMAIL_FROM`.
3. **Test on a real phone:**
   - Lock the screen while a preview plays.
   - Check the lock-screen controls and progress.
   - Try "Hey SK" hands-free and the spoken replies.
4. **Merge to `main`** when satisfied. Vercel then deploys production.

## 6. Known trade-offs

- **Third-party image requests:** artwork and photos load straight from Apple's and Wikimedia's servers, so they see the listener's IP address. No cookies or referrer are sent (checked in `security.spec.js`). Search terms are never sent to them. Search queries do reach Apple through SK's server, not from the listener's browser.
- **Previews are 30 seconds.** They are labelled everywhere and link to the full song.
- **No lyrics:** SK has no licensed lyrics source, and the panel says so.

More detail: [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md) and [PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md).
