# Testing report

**Run date:** 2026-12-07.

**Environment**

| | |
| --- | --- |
| OS | Windows 11 Pro |
| Node.js | 20.20.2 |
| Vite | 8.4.1 |
| React | 19.3.1 |
| Playwright | 1.65.2 |
| Browser | Installed Google Chrome (channel `chrome`) |

These are the actual results of the commands below, run on the final code.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` | **Pass**: 0 errors, 0 warnings |
| Unit and integration tests | `npm test` | **Pass**: 145 tests in 9 files |
| Production build | `npm run build` | **Pass**: 2,348 modules, no warnings |
| End-to-end tests | `npm run e2e` | **Pass**: 56 tests, including live playback in YouTube's official embedded player |

### Unit and integration tests

| Package | File | Tests | What it covers |
| --- | --- | --- | --- |
| `@sk/api-contracts` | `test/contracts.test.js` | 8 | Track contract (provider, playback type, availability, rights, attribution), provider and command validators. Rejects a streamable track without streaming rights, a YouTube track carrying a media URL, and direct audio without an https stream and licence. |
| `@sk/music-engine` | `test/providers.test.js` | 16 | YouTube and Jamendo normalisers (embeddable, private, region-blocked, licence parsing). Source selection: prefers the official Topic upload, rejects covers, karaoke and other songs, tolerates Hinglish spellings, and only accepts same-artist Jamendo uploads. External tracks stay out of editorial lists. |
| `@sk/music-engine` | `test/engine.test.js` | 35 | Every demo track passes the contract and has no streaming or download rights. Relationships are derived. Every language and decade is covered. Search covers artists, films, years with decade widening, moods, typos and Hinglish. Intent parsing covers English, Hindi (for example "गाना रोको" → pause) and Hinglish. Also covers clarification ("tum", duplicate versions), mood mix length and artist radio. |
| `@sk/web` | `src/features/slices.test.js` | 21 | Player queue, shuffle, repeat and volume rules. Library sanitisation and bounds. Family role permissions. Settings and admin whitelists. |
| `@sk/web` | `src/app/persistence.test.js` | 4 | Round-trip; never restoring a playing state; rejecting wrongly typed or tampered values; surviving corrupt JSON. |
| `@sk/web` | `src/services/playback/controller.test.js` | 13 | One active adapter. Switching provider stops the previous one first, and late events from it are ignored. A slow lookup never overrides a newer choice. Unavailable songs stay silent. Ended advances or repeats one song, and continuous play skips unplayable songs. UI pause and play reach the adapter, and YouTube's own controls sync back. History is written only on real playback and with consent. Turning YouTube off, media errors, and closing the embed. |
| `@sk/web` | `src/services/playback/sourceResolver.test.js` | 5 | Not configured, official-upload choice with caching, no substitution, quota exhausted, and YouTube turned off by the listener. |
| `sk-web` (root) | `test/api.test.js` | 10 | Serverless functions: configuration status reveals no key, GET only, key required, query and ID validation, Data API parameters (embeddable, music), quota mapping, Jamendo licence filtering, and no key in upstream error messages. |
| `@sk/web` | `src/app/routes.test.jsx` | 33 | Renders 28 route paths through the real router (including not-found states) with no React console errors. The auth forms validate and never claim to sign in. Play from search. An assistant command plays music. The create-playlist flow works. |

### End-to-end tests (production build, `vite preview`)

| Spec | Tests | What it checks |
| --- | --- | --- |
| `smoke.spec.js` | 28 | 27 routes load with a visible `h1`, no error boundary, and **zero console errors or uncaught page errors**. A deep link survives a hard reload. |
| `responsive.spec.js` | 9 | **No horizontal overflow** on 12 key pages at 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px, with no console errors. |
| `playback.spec.js` | 6 | **Live:** a real video from the artist's official channel (looked up through `/api/youtube/oembed`) plays in the visible official embed (≥ 200×200). YouTube reports PLAYING and the position advances. SK's pause reaches YouTube and the position stops. Space resumes. The full-screen player moves the same iframe over the artwork slot. Closing stops the embed. Switching to another song stops YouTube, with no second player or media element playing. **Mobile 360px:** the embed is ≥ 200×200, sits above the mini-player, causes no overflow, and the mini-player pause controls it. **No provider configured:** a catalogue song shows *Playback unavailable* with nothing playing, and next and previous work. A nonexistent video link is reported, not substituted. |
| `player.spec.js` | 3 | The dock, Space, the full-screen player and the queue work on a song without an authorised source. A Hinglish assistant command queues music. Natural-language search shows "SK understood". |
| `accessibility.spec.js` | 4 | The skip link is the first tab stop and moves focus to `main`. The dialog traps focus and returns it to its trigger. `prefers-reduced-motion` shortens animations. The light theme applies. |
| `security.spec.js` | 6 | Four pages, and **live YouTube embed playback**, run under the **exact CSP from `vercel.json`** with no violations. No request leaves the origin unless the listener asks for a recording, and a typed password never reaches localStorage. |

Live tests need internet access to youtube.com. `SK_E2E_OFFLINE=1` skips those 5 tests; CI sets it because YouTube may challenge data-centre IPs.

## Defects found by these tests and fixed

1. **Negative SVG heights in generated artwork.**
   - Seen as console errors on most pages in real Chrome.
   - Cause: `hashString` returns an unsigned 32-bit number, but the artwork code used the signed `>>` shift, so half of all seeds produced negative values. This also made those seeds fall back to a single motif.
   - Fix: use `>>>` and clamp the bar heights.
2. **Horizontal overflow on `/assistant` at 360–430px.**
   - Cause: a page rule meant for the intro text also stretched the orb's container.
   - Fix: scope the rule to the intro and clip the decorative glow.
3. **Lint (React compiler rules).**
   - Two components set state inside effects, and one memo could not be preserved.
   - Rewritten to adjust state during render and to use a pure, hoisted filter function.
4. **Ambiguous accessible names.** Two test locators matched more than one control. The tests now use exact names.
5. **Closing the YouTube player left it visible.** Closing it stopped playback but reported "paused", so the stage stayed on screen. It now reports "stopped" and hides, and play starts the source again.
6. **The YouTube stage was labelled "YouTube player"**, which screen-reader users could confuse with SK's own "Player" region. It is now "Official YouTube video".
7. **The CSP test harness applied SK's CSP to YouTube's iframe document**, which blocked it (`frame-ancestors 'none'`). The harness now adds headers to SK's own pages only, as production does.
8. **Root `npm test` failed** because `@sk/shared` has no tests yet. Its script now uses `--passWithNoTests`.

## Not tested, or tested only partly

- **Browsers:** only Chromium/Chrome was automated. Firefox, Safari (macOS and iOS) and real Android devices were not tested.
- **Screen readers** (NVDA, VoiceOver, TalkBack) were not tested. The ARIA patterns follow WAI-ARIA practices but have not been verified with assistive technology.
- **Colour contrast** was not measured with an automated tool such as axe.
- **Lighthouse and Core Web Vitals** were not measured. Bundle sizes are in the build output.
- **Catalogue songs (Bollywood and others) were NOT played end to end.** No `YOUTUBE_API_KEY` was available, so the search-and-resolve path was tested with unit tests and recorded API shapes only. Playback of original recordings was verified with one real official upload played through a pasted link, not through catalogue resolution.
- **Jamendo licensed audio was NOT played.** No `JAMENDO_CLIENT_ID` was available, and this network blocks api.jamendo.com (TLS connection refused). The direct-audio adapter and Jamendo normaliser are covered by unit tests with mock adapters only.
- **Sound output** was not verified by ear. Playback was verified through YouTube's own player state and its advancing position.
- **Ads:** whether YouTube showed ads during these runs was not recorded. If it does, the embed plays them first, and the tests allow 60 seconds for that.
- **Media Session** wiring is present. Lock-screen and hardware-key behaviour was not verified on a device.
- **Vercel deployment** was not performed. The `vercel.json` CSP was verified locally through request interception, not on Vercel's edge. The `/api` functions ran through the Vite preview server, not as Vercel functions.
- **The GitHub Actions workflow** (`.github/workflows/ci.yml`) has not been run on GitHub.

## Reproducing

```bash
npm ci
npm run lint
npm test
npm run build
npm run e2e        # uses local Chrome; PW_CHANNEL= npm run e2e uses bundled Chromium
```
