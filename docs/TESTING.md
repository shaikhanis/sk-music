# Testing

**Last full run:** 2026-12-08, on `feature/sk-music-premium-upgrade` after the zero-budget phase (Free Music, charts, PWA, assistant commands). Status per feature: [FINAL_IMPLEMENTATION_REPORT.md](FINAL_IMPLEMENTATION_REPORT.md). Earlier round: [UPGRADE_REPORT.md](UPGRADE_REPORT.md).

| | |
| --- | --- |
| OS | Windows 11 Pro |
| Node.js | 20.20.2 (CI and Vercel use 22) |
| Browser | Installed Google Chrome (Playwright channel `chrome`) |
| Database in tests | MongoDB in memory (`mongodb-memory-server-core`), a real `mongod`, not a mock |

These results come from actually running the commands at the end of this page.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | **Pass**: 0 errors, 0 warnings |
| Unit and integration tests | `npm test` | **Pass**: 338 tests (web 138, API 47, engine 116, contracts 8, functions and config 29). 311 before this round |
| Production build | `npm run build` | **Pass**: 2,399 modules; entry chunk 148 kB (47.5 kB gzip), catalogue 196 kB (68 kB gzip); `precache.json` lists 79 files (1.36 MB) and `sw.js` is stamped with the build id. Earlier round: 2,392 modules. The entry chunk is 134 kB (43 kB gzip); the catalogue chunk is 187 kB (65 kB gzip), with artist articles in their own 141 kB chunk loaded only on artist views |
| End-to-end tests | `npm run e2e` | **91 of 93** in one full run (8.3 min, 3 workers). The 2 failures were timeouts (the live YouTube embed re-measure, and the queue test at its 30 s limit); **both passed when run again on their own** (no code change). An earlier full run in this round, overlapping a unit-test run, also had 2 timeouts; one exposed a fragile wait in the new Free Music test, which was fixed. Every test has passed, but not all in one run |
| Dependency audit | `npm audit` | Not re-run this round (no dependencies were added) |

## Zero-budget round: what the new tests cover

| Test | Kind | Covers |
| --- | --- | --- |
| `packages/music-engine/test/archive.test.js` | Unit, recorded archive.org shapes (**mocked**) | Licence names and rejection of non-CC licences; one MP3 per recording (best copy), release order and titles; only `netlabels` releases play; tracks pass the track contract; search query strips Lucene syntax so words cannot widen the search; iTunes chart feed parsing |
| `test/discover.test.js` (new cases) | Function tests, **mocked** upstream | Chart shelf keeps chart order and caches 3 h; free search, shelf and release endpoints; id validation (400), unknown release (404), Archive busy (503) |
| `packages/music-engine/test/assistant.test.js` (new cases) | Unit, rules only (no AI service) | The brief's conversation; mood, playlist add and remove, queue, recommend, search, "who sings this", Hinglish volume; mood and playlist follow-up questions; a number inside a playlist name |
| `packages/music-engine/test/engine.test.js` (new case) | Unit | "Arijit Singh old songs" plays his earliest songs and says nothing matched exactly |
| `apps/web/src/app/routes.test.jsx` (new cases) | Component (jsdom) | `/free` and an invalid release link; the **K** key opens SK; mood → choice → "add this song to road trip" → "which one?" |
| `apps/web/e2e/free-music.spec.js` | Chromium; archive.org answers and audio **mocked** | Free Music → release page → licence and source links → the song's file is fetched and plays; free results in search; chart label on the Indian page |
| `apps/web/e2e/pwa.spec.js` | Chromium with service workers on; **simulated** offline | Manifest and icons; after one visit `/library` opens offline with the offline notice; the cache holds no `/api/` answers, audio or other sites |

Not covered by any automated test: real phones, JioSphere, lock screen, Bluetooth, calls, phone installation, and real microphones. See [BACKGROUND_PLAYBACK_TESTS.md](BACKGROUND_PLAYBACK_TESTS.md).

## Unit and integration tests (311, before the zero-budget round)

| Workspace | File | Tests | What it covers |
| --- | --- | --- | --- |
| `@sk/api` | `auth.test.js` | 15 | Unknown fields and NoSQL operator injection are rejected. Registration with Argon2id hashing and a secure, httpOnly, `SameSite=Strict` cookie. Login, lockout after 5 failures, refresh rotation, **reuse of an old refresh token revokes the session** (audited). CSRF origin check. Logout revokes access tokens immediately. Forged and `alg: none` tokens are rejected. Password reset gives the same answer for unknown emails, uses a one-time token and signs out every device. **The reset link comes from configuration, never from the Host header**, and the recipient is masked in logs. A guest refresh answers "signed out" without an error. |
| `@sk/api` | `account.test.js` | 3 | Profile and settings, password change (signs out other devices), **data export** and **account deletion** with cascade. |
| `@sk/api` | `library.test.js` | 6 | Likes, follows, saved albums and films. Unknown ids are rejected. Provider-track snapshots are validated and reach other devices. Guest import runs once without duplicates. History respects consent and paginates; searches stay unique and clearable. |
| `@sk/api` | `playlists.test.js` | 4 | CRUD and track order. Private playlists answer 404 to others. Family sharing and collaborative editing rights. Public share links are read-only. |
| `@sk/api` | `family.test.js` | 4 | Create, invite by code and by email (notification), accept and decline, roles (owner, admin, member), removal rules, leaving, deleting. |
| `@sk/api` | `admin.test.js` | 4 | Non-admins get 403. Stats, masked user list, regex-safe search. Role and status changes revoke sessions. Admins cannot change themselves, and the last admin cannot be demoted. Audit log, catalogue review, sync trigger. |
| `@sk/api` | `platform.test.js` | 11 | Health (booleans only), clean degradation without a database, `/accounts`, a production start without a strong secret is refused, security headers and no caching, JSON errors for bad input and huge bodies, CORS only for allowed origins, sign-in rate limiting, music search, the assistant uses rules without a key and accepts only schema-valid commands from the AI provider (recorded response), and notifications are private. The cron secret is tested in `admin.test.js`. |
| `@sk/web` | `src/app/routes.test.jsx` | 45 | Every route renders through the real router with no React console errors, including the new account, settings, notifications and shared-playlist routes. **Account flows against a stand-in API:** client validation, the server's error shown, the password never kept in state, sign-in loads the account library, the guest-import box is off by default, an external `next` link is never followed, a like is mirrored to the API, and the "accounts not available" state. **Admin gate:** guests and non-admins are refused, and the sample preview appears only without accounts. |
| `@sk/web` | `src/features/assistant/voice.test.jsx` | 5 | Voice input with a **stand-in SpeechRecognition** (jsdom has none): the consent notice, the live transcript, a spoken command runs and is marked as voice, a blocked microphone is explained, the Hindi recogniser, and a clear message when the browser has no speech support. A Devanagari request resolves to catalogue songs. |
| `@sk/web` | `src/services/playback/controller.test.js` | 20 | One active adapter, generation tokens, no substitution, queue rules, YouTube control sync, history consent, the "stop after each song" setting, **a YouTube video waiting for a tap gets a hint but is never paused**. **Keep playing:** at the last song SK adds its picks and plays on into them; nothing is added when the setting or autoplay is off or the queue repeats; a song skipped in its first 30 s is passed on as a skip. **Screen off:** a YouTube pause made by the browser while the page was hidden is resumed on return; a pause the listener chose stays paused. |
| `@sk/web` | `slices.test.js`, `persistence.test.js`, `sourceResolver.test.js` | 21 + 4 + 11 | Reducer rules, persistence safety, source selection. **Curated official uploads:** play with no API key, are checked again before use, are refused if removed or no longer official, fall back to search, respect the YouTube-off setting, and **still play when the check itself fails (offline, rate limited, YouTube busy)**. |
| `@sk/music-engine` | `engine.test.js`, `providers.test.js`, `transliterate.test.js`, `officialVideos.test.js` | 38 + 20 + 3 + 2 | Catalogue contract, search, intents, source selection (**fan channels that use an artist's name, club mixes, BPM edits, re-recordings and dubs are refused; the composer's Topic channel is accepted**; open YouTube search keeps only Topic, VEVO and label uploads of song length), the curated-upload list (real songs, valid unique ids), Devanagari → Hinglish transliteration ("अरिजीत सिंह" → "arijit singh" plays Arijit Singh). **Keep playing picks:** songs like the last one, new to the session, no artist twice in a row, mostly the same language; fewer from skipped artists, more from liked ones; only songs that can play. |
| `@sk/music-engine` | `discovery.test.js`, `assistant.test.js` | 19 + 16 | **Apple discovery:** songs become metadata that never plays by itself; a preview is kept only from Apple's own audio host and becomes a separate source labelled as a 30-second preview; the same recording from two storefronts is merged. **Preview matching for catalogue songs is strict:** covers, remixes, other versions and other singers are rejected, and no match is preferred to a weak one. Shelves keep only songs credited to their artists, and Coke Studio Pakistan drops other editions. **Wikipedia:** free-licence photos only, with the credit, and the right article for the artist. **Assistant:** answers to "SK" alone and ignores the name mid-sentence; tells stop from pause; plays a numbered result; picks an option by number or name; continues the last question, then forgets it when the listener moves on or waits too long; remembers the last numbered list; region, "more like this" and playlist requests; every command passes the shared contract. |
| `@sk/web` | `services/voice/handsFree.test.js`, `services/playback/mediaSession.test.js` | 10 + 4 | **Hands-free:** does nothing until turned on; ignores speech without the wake phrase; runs a command said with the phrase, or takes the next sentence; stops the microphone when the tab is hidden and restarts when it is back; pauses while SK speaks so it never hears itself; turns itself off, with the reason, when the microphone is blocked or speech recognition is missing; after SK asks a question, the next sentence is the answer. **Lock-screen progress:** position and duration reported for direct audio, kept inside the song, cleared when the length is unknown, and harmless in browsers without the API. |
| `@sk/api-contracts` | `contracts.test.js` | 8 | Track, provider and command validators. |
| root | `test/api.test.js` | 11 | Provider lookup functions: no key revealed, validation, quota mapping, licence filtering. oEmbed tells a busy YouTube (502) apart from a removed (404) or blocked (422) video. |
| root | `test/discover.test.js` | 7 | The discovery and health functions with `fetch` stubbed: Apple search answers with metadata only; input is validated before Apple is called; Apple's rate limit is reported as a temporary error; shelves and artist releases (not compilations by others). **Provider health reports status and latency, never keys or upstream URLs, and runs the real checks at most once per five minutes.** |
| root | `test/css.test.js` | 1 | `-webkit-backdrop-filter` is never written after `backdrop-filter` (the minifier then dropped the one Chrome uses). |
| root | `test/vercel-config.test.js` | 4 | The production headers in `vercel.json`: **microphone allowed for this site only**, strict CSP, API rewrite before the SPA fallback, function and cron configuration. |

## End-to-end tests (87)

They run against the **production build** (`vite preview`) with the **real API** and an in-memory MongoDB, started by `apps/web/e2e/serve.mjs`.

| Spec | Tests | What it checks |
| --- | --- | --- |
| `accounts.spec.js` | 6 | **Register → like a song → reload → still liked → the same library on a second browser → sign out removes it from this device** (no email or password in localStorage, no console errors). Playlists are saved to the account. Rename, devices list, masked email, password rules. Forgot password gives the same answer for any address. **Family invitation by email: the invitee gets a notification, accepts, and both see each other in the room.** Admin console: live data for an `ADMIN_EMAILS` account, refused for a normal account, masked emails, audit log. |
| `voice.spec.js` | 2 | Tap to talk with a **stand-in recogniser** injected into the page: consent, the listening state, a spoken "next song" runs and is answered. A browser without speech recognition gets a clear message. |
| `discovery.spec.js` | 6 | With Apple's answers **recorded** (no network) and a silent WAV for preview audio. The Pakistani page fills its Coke Studio shelf; a song plays **labelled as a 30-second preview**, and the Now Playing panel names the source and says lyrics are not available. Search adds Apple's results after SK's own, with links to artist pages. The assistant numbers its answers and **"play number 2" plays the second song**. "Play Arijit Singh" gets a **follow-up question** with quick replies. A catalogue song with no full-length source plays Apple's preview of the same recording, with a link to the full song. On a 360 px phone the full-screen player fits while a preview plays. |
| `smoke.spec.js` | 35 | 34 routes load with a visible `h1`, no error boundary, and **zero console errors**. A deep link survives a hard reload. |
| `responsive.spec.js` | 10 | **No horizontal overflow** on 16 pages, including the new account, settings and notifications pages, at **360, 375, 390, 430, 768, 1024, 1280, 1366, 1440 and 1920 px**. |
| `playback.spec.js` | 7 | **"Mere Sapno Ki Rani" plays its verified official upload with no YouTube API key and no search.** Live official YouTube embed: plays, pauses, full-screen, close, provider switching, mobile layout, *Playback unavailable* without a provider. |
| `security.spec.js` | 6 | Pages and live YouTube playback under the exact CSP from `vercel.json`. **Nothing but artwork leaves the origin** unless the listener asks for a recording: cover art (Apple) and photos (Wikimedia) are plain image requests **with no cookie and no Referer**. A failed sign-in shows the server's error, and the password is never stored. |
| `player.spec.js`, `accessibility.spec.js` | 4 + 4 | Player controls, assistant, search. **At the last song, 10 songs "Picked by SK" line up; with "Keep playing similar songs" off, none.** Skip link, focus trap, reduced motion, light theme. |
| `mobile.spec.js` | 6 | On a **Pixel 7** (touch, 412 px): **the full-screen player fits the screen with its controls visible.** Ask SK opens full width with its Close button on screen and closes. The SK AI message box stays above the tab bar. **Inner pages have a Back button** (a deep link with no history goes home; otherwise back to the previous page); tab pages have none. **YouTube search for a song outside the catalogue keeps only official uploads** (lyric channels, slowed/reverb and shorts are left out and counted). Without a key, the page says what is needed. |
| `mobile-autoplay.spec.js` | 1 (live) | A phone browser that only lets video start from a tap inside the player (`--autoplay-policy=user-gesture-required`, as on iPhone): the app says *Tap ▶ on the video*, one tap starts it, and the next song then starts by itself. |

Since this round, `noAuthorisedSource()` in `e2e/helpers.js` also switches Apple previews off (Settings › Audio), so the tests that expect *Playback unavailable* still see it; `discovery.spec.js` covers previews. A cover or photo that Apple's or Wikimedia's servers do not deliver is replaced by SK's generated art, so its failed load is not counted as an SK console error (CSP violations still are).

`SK_E2E_OFFLINE=1` skips the 7 tests that need youtube.com. CI sets it because YouTube may challenge data-centre IPs.

## Live deployment (2026-12-08)

Against <https://sk-music-plum.vercel.app>, guest mode (no database or keys configured yet):

| Check | Result |
| --- | --- |
| Pages and deep links (`/`, `/movie/ddlj`, `/login`) | 200 |
| `/api/v1/health` | 503 `degraded`, `db: not_configured`: correct until `MONGODB_URI` and `JWT_ACCESS_SECRET` are set |
| `/api/v1/accounts` | `{"available": false}` |
| `/api/providers` | YouTube embed and links on; search off (no `YOUTUBE_API_KEY`) |
| Security headers | CSP, HSTS, `nosniff`, `Permissions-Policy: microphone=(self)` present |
| `PW_BASE_URL=https://sk-music-plum.vercel.app npx playwright test` (smoke, security, playback, player, accessibility, voice, responsive) | **65 of 66 pass**, live YouTube playback included. The 1 failure is expected: the sign-in test needs accounts, and the button is disabled while accounts are off |

The accounts spec was not run live, for the same reason.

**Mobile round, against the live site after deploying commit f322008:** `PW_BASE_URL=https://sk-music-plum.vercel.app npx playwright test` with the mobile, mobile-autoplay, playback, smoke and responsive specs: **58 of 58 pass**, including the live iPhone-style tap-to-start test. It was this live run that found the missed "buffering" state, fixed in f322008.

**Second mobile round, against the live site after deploying commit 94e2447:** the mobile, mobile-autoplay, player, playback, smoke and responsive specs: **63 of 63 pass**. The live CSS keeps the standard `backdrop-filter`.

## Defects found in the upgrade round and fixed

1. **The full-screen player overflowed phones while the artwork glow "breathed".** The halo grew past the screen edge at its largest. It is now smaller and no longer widens the page; `discovery.spec.js` measures it at 360 px after 2.5 s.
2. **Two "Playback source" panels on wide screens** (the new Now Playing panel and the full-screen player). The tests now look inside the dialog, and both panels say the same thing.
3. **The floating YouTube player covered the new Now Playing panel.** It now sits to the left of the panel.
4. **The admin provider check could use up the YouTube quota** if the page was reloaded repeatedly. Results are cached for 5 minutes.
5. **A Wikipedia licence object was rendered as text**, which would have crashed the artist page. A credit component now renders it.
6. **The catalogue chunk carried every artist biography** (328 kB). Biographies now load separately; the catalogue chunk is 187 kB.

## Defects found in the second mobile round and fixed

1. **Every frosted-glass bar lost its blur on Android.** The production CSS minifier kept only `-webkit-backdrop-filter` when it came after `backdrop-filter`, and Chrome ignores the prefixed one, so text scrolling under the tab bar, the player and the top bar showed through. The order is swapped everywhere and `test/css.test.js` guards it.
2. **The full-screen player ran off the right edge of phones** when a long status line (such as *Playback unavailable — …*) was showing: a `1fr` grid column grew to fit it. Now `minmax(0, 1fr)`, with an end-to-end check.
3. **A provider check on every page load.** The first version of "keep playing" asked `/api/providers` at start-up, which hit SK's own rate limit in fast page-by-page tests. It is now asked once, only when SK first picks songs.

## Defects found in the mobile round and fixed

1. **A verified song showed *Playback unavailable* when the check failed.** The oEmbed endpoint reported every non-200 answer from YouTube (including 429 and 5xx) as "not found", and the player then gave up. A busy YouTube now answers 502, and a failed check falls back to the verified upload; YouTube's own player still reports a removed video.
2. **No way back on phones.** Inner pages (film, artist, album, playlist, settings…) had no Back button on mobile. Added to the top bar below 1024 px.
3. **iPhone-style browsers looked stuck on "Buffering…" for 6 s**, then said "Press play", which did nothing because only a tap on YouTube's player counts. The app now watches YouTube's player for up to 20 s and says *Tap ▶ on the video* (highlighting it) when it stays unstarted, or keeps buffering for 8 s. The hint never pauses the video, because a slow network looks the same. Found by running the live test against production, where YouTube briefly reports "buffering" before it waits for the tap.

## Defects found by these tests and fixed (earlier round)

1. **Password-reset poisoning.** The reset link used the request's `Host` header when `PUBLIC_APP_URL` was missing, so an attacker could make SK email a link to their own site. It now uses configuration only, and a test sends a forged `Host` header.
2. **Microphone blocked in production.** `vercel.json` sent `Permissions-Policy: microphone=()`, which would have disabled voice input on Vercel. Local previews do not send that header, so it would not have shown up in testing. It is now `microphone=(self)`, guarded by a test.
3. **Console errors for every guest.** The session check answered 401 when there was no cookie, and Chrome logs every 4xx as a console error. A missing cookie now answers "signed out" with 200, and `/api/v1/accounts` reports whether accounts exist.
4. **Masked emails revealed their length.** The web mask now has a fixed length, like the server's.
5. **Smaller fixes:** e2e waits that started after the click (race), ambiguous locators, timeouts too short for Argon2 work under parallel workers, and a full-screen position check that gave up before the sheet's open animation finished under load.

## Not tested, or tested only partly

- **Accounts were not tested live.** The live site has no database yet, so register, sign-in, family and admin ran only locally against an in-memory MongoDB. Vercel Cron and MongoDB Atlas have not run.
- **Apple cover art was not seen on screen.** This office network's DNS filter blocks `*.mzstatic.com`, so covers fall back to SK's generated art here. Matches were checked by data (12 random catalogue matches all correct); the covers need a look on the preview from an ordinary network. Wikimedia photos load and were checked on screen.
- **Screen-off playback of previews, lock-screen controls and progress, spoken replies and "Hey SK" hands-free** need a real phone. Unit tests cover the logic only.
- **Real speech recognition** was not tested. Automated browsers have no microphone or speech service, so voice tests use a stand-in that fires the same events. Hindi recognition quality depends on the browser's speech service.
- **OpenAI was not called live.** No key was available. The server path is tested with a recorded OpenAI-shaped response, plus the fallback to rules.
- **Email sending (Resend)** was not tested live; in development the reset link is written to the server log.
- **Curated official uploads:** `npm run verify:videos` confirmed all 163 entries (public, embeddable, accepted by the matcher) on 2026-12-08. One of them, "Mere Sapno Ki Rani", was played end to end in the browser tests; the others were checked through oEmbed, not each played.
- **Catalogue songs through YouTube search** and **Jamendo audio** still have not been played end to end: no `YOUTUBE_API_KEY` or `JAMENDO_CLIENT_ID` was available, and this network blocks api.jamendo.com.
- **Browsers:** only Chromium/Chrome. **Screen readers, colour contrast tools, Lighthouse:** not run.
- **The GitHub Actions workflow** has not been observed running on GitHub.
- **Load:** rate limits and Argon2 cost were not load-tested.

## Reproducing

```bash
npm ci
npm run lint
npm test
npm run build
npm run e2e                       # local Chrome; PW_CHANNEL= uses bundled Chromium
SK_E2E_OFFLINE=1 npm run e2e      # without internet access to YouTube
```
