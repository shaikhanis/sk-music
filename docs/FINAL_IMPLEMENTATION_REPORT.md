# SK Music: final implementation report (zero-budget phase)

**Branch:** `feature/sk-music-premium-upgrade` · **Date:** 2026-12-08 · **Production:** unchanged (https://sk-music-plum.vercel.app still runs `main`).

Status labels used throughout:

- **COMPLETED AND VERIFIED**: built, and checked by tests or live requests.
- **IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED**: built and tested in desktop Chromium, but phone behaviour has not been observed.
- **PARTIALLY IMPLEMENTED**: part of what was asked works; the rest is explained.
- **BLOCKED BY PROVIDER RESTRICTIONS**: a provider's terms or technology forbid it.
- **NOT POSSIBLE WITH CURRENT FREE INFRASTRUCTURE**: it would need a paid service or a native app.

No paid service was added. Every outside service is listed with its free limits in [PROVIDER_CAPABILITIES.md](PROVIDER_CAPABILITIES.md).

## 1. Features already present (kept working)

| Feature | Status |
| --- | --- |
| Home, Search, Explore, artist, film, album and playlist pages, Made For You, moods, decades | COMPLETED AND VERIFIED |
| Player: play, pause, next, previous, seek, volume, mute, shuffle, repeat, queue, recent, favourites, playlists, mini and full-screen players, error states | COMPLETED AND VERIFIED |
| Official YouTube uploads in the visible player (163 of 182 catalogue songs without a key) | COMPLETED AND VERIFIED (live) |
| Apple catalogue discovery with 30-second previews, Apple cover art, Wikimedia artist photos | COMPLETED AND VERIFIED |
| Guest use with library, history, search history, favourites, playlists, follows, language and theme settings on the device | COMPLETED AND VERIFIED |
| Accounts, family groups, admin console | COMPLETED AND VERIFIED locally. Off on the live site until MongoDB Atlas is configured. |

## 2. Features improved in this phase

| Feature | What changed | Status |
| --- | --- | --- |
| Search | Adds a *Free full-length music* section (paged, cached, with a busy state) | COMPLETED AND VERIFIED |
| Region pages and Explore | Charts first. New shelves: Indian indie, ghazals, devotional, classical, party, K-pop, J-pop, Arabic, Latin | COMPLETED AND VERIFIED |
| SK assistant | Mood conversation, add to and remove from playlists, queue, recommend, voice search, play favourites, "who sings this", Hinglish volume, and honest fallbacks ("Arijit Singh old songs" plays his earliest songs and says nothing matched exactly) | COMPLETED AND VERIFIED (rules only, no AI service) |
| Keyboard activation | **K** opens SK with the text box ready | COMPLETED AND VERIFIED |
| Player source labels | A *Free release* label and source panel with licence and link | COMPLETED AND VERIFIED |
| Provider health page | Adds iTunes charts and the Internet Archive | COMPLETED AND VERIFIED |
| Settings | *Install the app* section; updated credits | COMPLETED AND VERIFIED |

## 3. New features

| Feature | Status |
| --- | --- |
| **Free Music** (`/free`): 7 curated shelves of Creative Commons netlabel releases from the Internet Archive | COMPLETED AND VERIFIED (live API and audio checked; tests use recorded data) |
| **Free release page** (`/free/release/:id`): full-length songs, licence, attribution, link to archive.org | COMPLETED AND VERIFIED |
| **Charts**: iTunes Store top songs for India, UAE, UK and US, refreshed every 3 hours | COMPLETED AND VERIFIED (live) |
| **Installable app (PWA)**: manifest, 4 icons (any and maskable), app shortcuts (Search, Talk to SK, Free Music), install card, offline banner | COMPLETED AND VERIFIED in desktop Chromium; install on a phone not verified |
| **Service worker**: offline app shell, caching only SK's own code; never music, artwork or API answers; a fresh cache for each deployment | COMPLETED AND VERIFIED (Chromium simulated offline) |

## 4. Limitations

- **Full-length Bollywood, Pakistani and other label music plays only through YouTube's visible player.** No free provider licenses those recordings as audio files. **BLOCKED BY PROVIDER RESTRICTIONS.**
- **YouTube songs cannot play in the background or with the screen off.** YouTube's terms forbid it, and SK does not extract audio, hide the player or skip ads. **BLOCKED BY PROVIDER RESTRICTIONS.**
- **Free Music is independent netlabel music**, not film songs, and is mostly under non-commercial licences.
- **Pakistan has no Apple chart.** SK says so and offers the India chart.
- **Always-on "Hey SK" with the screen off: NOT POSSIBLE WITH CURRENT FREE INFRASTRUCTURE** (see section 8).
- **Audius, Free Music Archive and MusicBrainz are not integrated** (reasons in PROVIDER_CAPABILITIES.md).
- **Vercel Hobby is for personal, non-commercial use.** A commercial launch needs a paid plan and licensed music.
- Full list: [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md).

## 5. Free providers

| Provider | Used for | Key needed | Card needed | Checked live |
| --- | --- | --- | --- | --- |
| Apple iTunes Search API | Discovery, metadata, cover art, 30-s previews | No | No | Yes |
| Apple iTunes Store RSS charts | Top songs per country | No | No | Yes (PK chart empty) |
| Internet Archive (netlabels) | Full-length CC music | No | No | Yes |
| YouTube IFrame player | Official uploads, visible | No | No | Yes |
| YouTube Data API v3 | Finding official uploads (optional) | Yes (free) | No | Answers 403 without a key |
| Wikipedia / Wikimedia Commons | Artist bios and photos | No | No | Yes |
| Jamendo | CC music (optional) | Yes (free client ID) | No | No: blocked on the dev network |
| Vercel Hobby, MongoDB Atlas M0, Resend | Hosting, accounts, email | Account | No | Vercel yes; Atlas and Resend not configured |

## 6. Playback availability

| Case | How SK shows it | Background play |
| --- | --- | --- |
| **Direct audio**: free release (full length) | *Free release* + licence | Designed to work (IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED) |
| **Direct audio**: Apple preview (30 s) | *Preview · 30 s* | Designed to work (IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED) |
| **Official embed**: YouTube | *YouTube*, visible player | No (BLOCKED BY PROVIDER RESTRICTIONS); resumes when you return |
| **Metadata only** | Song shown with a link to Apple Music | Nothing plays |
| **Unavailable** | *Playback unavailable*, never a substitute | — |

## 7. Background playback test results

**IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED.** Media Session controls, one audio element, honest handling of system pauses, and resume on return are built and unit-tested. Free full-length audio now exists to play in the background. **None of the 10 scenarios has been run on a phone, in JioSphere or anywhere else.** No phone was available, and desktop results are not presented as phone results. The 10-scenario table per browser and a step-by-step checklist for JioSphere and Chrome are in [BACKGROUND_PLAYBACK_TESTS.md](BACKGROUND_PLAYBACK_TESTS.md).

## 8. Wake word

**PARTIALLY IMPLEMENTED.** "Hey SK" works hands-free while SK is open and on screen, in browsers with speech recognition (Chrome, Edge, Samsung Internet; JioSphere untested). It cannot work in the background or with the screen locked: browsers stop the microphone, and a free on-device engine would need a custom-trained model and would stop in the background too. An always-on wake word is **NOT POSSIBLE WITH CURRENT FREE INFRASTRUCTURE**; it needs a native app. Fallbacks: tap to talk, typing, the **K** key, quick-reply buttons, the *Talk to SK* app shortcut, and the Listening/Awake/Speaking indicator. Details: [SK_ASSISTANT_STATUS.md](SK_ASSISTANT_STATUS.md).

## 9. Mobile

| Item | Status |
| --- | --- |
| Layouts from 320 px, bottom navigation, mini-player, full-screen player | COMPLETED AND VERIFIED (automated at phone sizes in Chromium) |
| Install to home screen | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED |
| Offline banner and offline app shell | COMPLETED AND VERIFIED in Chromium; IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED on phones |
| Lock-screen controls, background audio, Bluetooth, calls | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED |
| Microphone and speech on phones | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED |

## 10. Tests

All numbers come from running the commands on 2026-12-08 (Windows 11, Node 20.20.2, installed Chrome). Details: [TESTING.md](TESTING.md).

| Check | Result |
| --- | --- |
| Lint (`npm run lint`) | Pass, 0 errors, 0 warnings |
| Unit and integration (`npm test`) | **338 of 338 pass** (web 138, API 47, engine 116, contracts 8, functions and config 29) |
| End-to-end (`npm run e2e`, 93 tests) | **91 of 93 in the last full run**; the 2 timeouts (live YouTube re-measure, queue test at 30 s) **passed when rerun alone**. Every test has passed, but not all in one run. |

**Mocked versus real:**

- Archive.org and iTunes answers in the unit, function and Free Music browser tests are **recorded data (mocked)**, and Free Music audio is a silent file.
- The YouTube playback tests use the **live** YouTube player.
- Offline is Chromium's **simulated** offline mode.
- Speech uses a **mocked** recogniser.
- **No result in this report comes from a real phone.**

Separately from the tests, these were **checked live** against the real services from the development machine:

- Internet Archive search, release metadata and audio (HTTP 206, `audio/mpeg`).
- iTunes charts for IN, AE, GB and US (50 songs each, with previews); PK is empty.

## 11. Build

`npm run build`: **pass**, 2,399 modules in about 3.4 s. Output stays in `apps/web/dist`:

- Entry chunk: 148 kB (47.5 kB gzip).
- Catalogue chunk: 196 kB (68 kB gzip).
- Pages are separate lazy chunks.
- The build also writes `dist/precache.json` (79 files, 1.36 MB, SK's own code and the Latin font) and stamps `dist/sw.js` with the build id, so each deployment replaces the previous cache.

## 12. Commits

On `feature/sk-music-premium-upgrade`, with `main` untouched:

| Commit | Contents |
| --- | --- |
| `bd193ba` | Premium upgrade: discovery, previews, real artwork, redesign, conversational SK |
| `4b82d2e` | Upgrade report: preview build result |
| *Zero-budget phase* (the commit that adds this report; see `git log`) | Free Music (Internet Archive), charts, new shelves, PWA, assistant commands, K shortcut, tests and the five reports |

## 13. Vercel status

- **Production** (https://sk-music-plum.vercel.app) is unchanged. `main` was not touched, and nothing was merged or promoted.
- **This branch** is pushed to GitHub, and Vercel builds a **preview** from it automatically.
  - The previous push's preview built successfully.
  - The preview link could not be opened from here: the branch name is long, so Vercel shortens the link with a hash, and finding it needs your Vercel login.
  - Open the project's *Deployments* tab and pick the newest `feature/sk-music-premium-upgrade` deployment.
- `vercel.json`:
  - The Content Security Policy now allows `archive.org` for images and audio, and nothing else new.
  - `sw.js` and `precache.json` are served with `no-cache`, and the manifest with its proper content type.
  - The output directory is still `apps/web/dist`.
- **Free-tier note:** Vercel Hobby is for personal, non-commercial use. No paid feature is used.

## 14. Credentials and decisions needed from you

Nothing in this phase needs a paid service. These are optional, free, and only you can do them:

| What | Why | Where |
| --- | --- | --- |
| **Test on your phone** (JioSphere and Chrome) | The only way to verify background play, lock screen, Bluetooth, calls and install | Checklist in [BACKGROUND_PLAYBACK_TESTS.md](BACKGROUND_PLAYBACK_TESTS.md) |
| **Approve merging to `main`** | Production changes only when you say so | Review the preview first |
| `YOUTUBE_API_KEY` (free, no card) | Lets SK find official uploads for any song, about 95 new searches a day | Google Cloud console → Vercel environment variables |
| `JAMENDO_CLIENT_ID` (free, non-commercial) | More CC music; could not be tested from the dev network | Jamendo developer portal → Vercel |
| MongoDB Atlas M0 + `MONGODB_URI`, JWT secrets (free) | Accounts and sync on the live site | See [DEPLOYMENT.md](DEPLOYMENT.md) |

No credentials were created, read or stored during this work. Keys belong only in Vercel's environment variables, never in the repository.
