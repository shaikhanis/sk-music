# SK Music — Upgrade audit (Phase 1)

**Date:** 2026-12-08 · **Audited commit:** `4e200e3` on `main` · **Work branch:** `feature/sk-music-premium-upgrade`

All results below come from commands run during this audit, on Windows 11 with Node 20.20.2 and Chrome. Where something could not be checked, this page says so.

## 0. Baseline checks (run on `main`, before any change)

| Check | Command | Result |
| --- | --- | --- |
| Install | `npm ci` (already installed) | OK |
| Lint | `npm run lint` | **Pass**, 0 errors, 0 warnings |
| Unit and integration tests | `npm test` | **Pass**, 240 of 240 (web 106, api 47, music-engine 63, api-contracts 8, root 16) |
| Production build | `npm run build` | **Pass**, output in `apps/web/dist` |
| End-to-end | `npm run e2e` | See §0.1 |
| Live site | `https://sk-music-plum.vercel.app` | Pages load. `/api/v1/health` = `degraded`, `db: not_configured`, `ai: rules`. `/api/providers`: YouTube search **off**, Jamendo **off** |

### 0.1 End-to-end baseline

Recorded in [UPGRADE_REPORT.md](UPGRADE_REPORT.md) §14 once the run finished, to keep this page about the code as found.

### 0.2 Provider reachability from this network

| Service | Reachable? | Use |
| --- | --- | --- |
| iTunes Search / Lookup API (`itunes.apple.com`) | **Yes** | Broad song, artist and album metadata, official cover art, 30-second previews |
| Apple preview audio (`audio-ssl.itunes.apple.com`) | **Yes** (206, `audio/x-m4p`) | Direct audio that can play with the screen off |
| Wikipedia REST and MediaWiki APIs | **Yes** | Artist photos (free licences only) and short biographies |
| YouTube Data API | Yes (403 without a key) | Needs `YOUTUBE_API_KEY` |
| Apple Music RSS charts | **No** (TLS blocked here) | Not used |
| Deezer, MusicBrainz, Audius, Jamendo, LRCLIB | **No** (TLS blocked here) | Cannot be built and tested from this machine |

## 1. Working features (verified by the tests above, or live)

- Monorepo: `@sk/shared` → `@sk/api-contracts` → `@sk/music-engine` → `@sk/web` and `@sk/api`. Clean boundaries, a provider registry, and a track contract that refuses tracks claiming streaming rights they do not have.
- One playback controller with exactly one active adapter (official YouTube IFrame or one `HTMLAudioElement`), generation tokens against races, *Playback unavailable* instead of substitution, keep-playing suggestions, and resume after a browser pause while the screen was off.
- 163 of 182 catalogue songs play their verified official YouTube upload with no API key.
- Accounts (Argon2id, httpOnly refresh cookie, rotation with reuse detection, CSRF origin check), library sync, playlists, family groups, notifications, admin with an audit log, data export and account deletion. Tested against a real in-memory MongoDB.
- Tap-to-talk voice (Web Speech API, English and Hindi), a rule-based Hinglish and Devanagari intent parser, an optional OpenAI interpreter with a strict JSON schema, and validation of every command on both server and client.
- Strict CSP, HSTS, `Permissions-Policy: microphone=(self)`, rate limits, input validation with Zod.

## 2. Broken features

No automated test fails, and no crash was found. The defects are product gaps rather than crashes:

| # | Defect | Evidence |
| --- | --- | --- |
| B1 | On the live site, **every song outside the 163 curated uploads is unplayable**, and so is all search beyond the catalogue, because `YOUTUBE_API_KEY` is not set. | `/api/providers` → `youtube.search: false` |
| B2 | **Accounts, family and admin are off live.** Sign-in buttons are disabled. | `/api/v1/health` → `db: not_configured` |
| B3 | **No audio continues with the screen off for any catalogue song.** All 163 playable songs use the YouTube embed, which the platform pauses. The Media Session code exists but only ever runs for Jamendo, which is off. | `sourceResolver.js`, `/api/providers` |
| B4 | `mediaSession.setPositionState` is never called, so lock-screen progress is missing even for direct audio. | `mediaSession.js` |
| B5 | The assistant **cannot answer follow-ups**: "play the second one", "add it to favourites" after a list, "what is playing?", or a mood after "play Atif Aslam". Every request is parsed alone. | `intentParser.js`, `useAssistant.js` |
| B6 | "Stop" maps to **pause**; there is no real stop command. | `PAUSE_WORDS` in `intentParser.js` |

## 3. Incomplete features

- **Music discovery is limited to 182 hand-entered songs** (93 films, 200 people). With no YouTube key, nothing beyond them can be found.
- **Pakistani music:** a handful of catalogue songs. No Coke Studio Pakistan, PSL, Pakistani film or independent coverage.
- **Regional Indian music:** 4 Punjabi songs; Marathi, Tamil, Telugu, Malayalam, Kannada, Bengali, Gujarati and Bhojpuri are thin or absent.
- **Artwork:** generated gradients and monograms only. No real covers, film posters or artist photos.
- **Artist pages:** editorial one-line notes labelled "not a licensed biography"; no discography beyond the catalogue.
- **Recommendations:** an on-device recommender exists, but Home does not separate editorial, algorithmic and AI picks.
- **Voice:** text replies only (no speech output), no hands-free mode, and no wake word.
- **Native mobile app:** a plan in `apps/mobile/README.md`; no code.
- **Lyrics:** none (no licensed source configured).
- **Provider health:** the admin page shows whether keys are configured, but never checks that a provider actually answers.

## 4. UI and UX problems

Screenshots of the live site at 1440 px and 390 px were reviewed.

1. **Home reads like a landing page, not a music app.** A 560 px hero with a 72 px headline, a glowing orb and two rows of chips fill the first screen. There is no music above the fold on desktop and almost none on phones.
2. **Generated monogram art everywhere** ("AS" in a green circle for Arijit Singh). It looks like a placeholder and makes rows of cards hard to tell apart.
3. **Navigation does not match how people browse music.** It has no New Releases, Albums, Pakistani, Indian or Regional sections, and labels like "Singer Universe" and "Mood Engine" are unclear.
4. **No right panel** for the current song, queue or artist on wide screens.
5. **Heavy use of gradients, glows and large radii** (signature gradient buttons, aurora backgrounds, an orb). This looks less premium than a calmer surface would.
6. **The idle player bar** ("Nothing playing yet…") takes 84 px on every page.
7. **Phones:** the hero pushes content below the fold, and the centre "SK AI" tab button is oversized.

## 5. Music catalogue limitations

- The catalogue is **metadata only**, with no audio rights. Playback depends on official YouTube uploads (visible embed only) or Jamendo (off).
- No licensed full-length direct-audio provider exists for mainstream Bollywood, Pakistani or international music. That needs a commercial licence; no free API grants it.
- **Available without new contracts:** the iTunes Search API (reachable here) gives real metadata and official cover art across Bollywood, Pakistani (Coke Studio, Atif Aslam), Marathi, Punjabi, Tamil and old film songs, plus Apple's **30-second previews**. Apple's terms allow showing this content to promote it, with a link to Apple Music. Previews are clips, not full songs, and must be labelled as such.
- Wikipedia gives freely licensed artist photos (`pilicense=free`) and biography extracts, under CC BY-SA, with attribution.

## 6. Voice assistant limitations

- Tap-to-talk only; the microphone must be opened by hand each time.
- No text-to-speech.
- No conversation memory (see B5).
- **Wake word:** a browser tab cannot listen while hidden or with the screen locked. Chrome's Web Speech API also sends audio to Google's servers for every utterance, so an always-listening mode must be opt-in, visible and limited to when the tab is visible. An on-device wake-word engine (for example Picovoice Porcupine) needs an access key and a trained keyword; "SK" (two short syllables) is a weak wake phrase, and "Hey SK" is more reliable. Background wake-word listening needs a native Android foreground service with a persistent notification; iOS does not allow it for third-party apps.

## 7. Playback and background limitations

| Source | Background / screen off | Why |
| --- | --- | --- |
| Official YouTube embed | **Not possible** | YouTube's terms require a visible player; phone browsers pause it when hidden |
| Jamendo direct audio | Possible (not testable here) | Needs `JAMENDO_CLIENT_ID`; api.jamendo.com is blocked on this network |
| Apple 30 s previews (proposed) | **Possible** | `HTMLAudioElement` with Media Session; clips are 30 s long |
| Full-length mainstream songs as direct audio | **Not possible without a licence** | No free provider grants full-length streaming of label catalogues |

## 8. Backend and database problems

- MongoDB Atlas is not configured for production (B2). The code connects on demand, creates its indexes and degrades cleanly.
- Rate limits are kept in memory per function instance; that is documented.
- The new-release sync uses YouTube only, so it is skipped without a key.
- There are no provider health checks (only whether each key is present).
- There is no server-side metadata discovery endpoint other than YouTube search.

## 9. Missing credentials (all server-side; none are in the repository)

| Variable | Unlocks |
| --- | --- |
| `MONGODB_URI`, `JWT_ACCESS_SECRET`, `PUBLIC_APP_URL`, `ADMIN_EMAILS`, `CRON_SECRET` | Accounts, sync, family and admin on the live site |
| `YOUTUBE_API_KEY` | Full-length playback of any song via official uploads, and release sync |
| `JAMENDO_CLIENT_ID` | Creative Commons full-length direct audio (non-commercial) |
| `OPENAI_API_KEY` | Server-side AI interpretation |
| `RESEND_API_KEY`, `EMAIL_FROM` | Password-reset email |
| *(Picovoice access key, store accounts)* | On-device wake word in a native app |

## 10. Deployment problems

- None blocking. `vercel.json` is correct: `outputDirectory: apps/web/dist`, `npm ci --include=dev`, rewrites, cron, headers.
- The CSP allows only `i.ytimg.com` and `*.jamendo.com` for images and media. Any new artwork or preview host (`*.mzstatic.com`, `audio-ssl.itunes.apple.com`, `upload.wikimedia.org`) must be added deliberately, and the CSP test updated.
- New `/api/*` functions must also be added to the Vite dev plugin route table (`apps/web/vite/apiPlugin.js`).
- This working folder is not linked to the Vercel CLI. Previews come from the GitHub integration when a branch is pushed.

## 11. Recommended implementation order

1. **Discovery provider (iTunes)** behind a server function, with caching, rate limits and an SK track contract mapping. Previews count as direct audio with an explicit `preview` label. This unlocks broad search, real artwork and background-capable audio without new contracts.
2. **Artwork and artist data:** Wikipedia (free-licence) photos and biographies, iTunes covers for catalogue songs and films, with attribution. Allow those hosts in the CSP.
3. **Design system and shell redesign:** a calmer charcoal palette with one accent, the sidebar from the brief, a right Now Playing / Queue panel on wide screens, a compact player bar, and a mobile mini-player.
4. **Home, search and artist pages** rebuilt around real artwork and shelves (Indian, Pakistani, regional, international, new releases), with recommendation sections labelled by source.
5. **Player:** a preview fallback chain (full official upload first, then a labelled 30 s preview), Media Session position state, volume fades.
6. **Conversational SK:** dialogue context (clarify the mood, "the second one", "add it", "what's playing", "stop"), spoken replies, and an opt-in foreground "Hey SK" hands-free mode, honestly labelled.
7. **Provider health checks** in the API and admin.
8. **Tests:** unit tests for the new provider, dialogue and wake-phrase logic; update the e2e suite for the new shell; then lint, test, build and e2e.
9. **Preview deployment** from the feature branch; production only after the preview is verified and the owner approves.
10. **Native Android/iOS app** (Expo with a background-audio module and a foreground-service wake word) as a separate project phase. It needs store accounts, a wake-word licence and real devices, so it should not be half-built inside this round.
