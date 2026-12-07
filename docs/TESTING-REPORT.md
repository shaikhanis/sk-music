# Testing report — Phase 1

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
| Unit and integration tests | `npm test` | **Pass**: 97 tests in 5 files |
| Production build | `npm run build` | **Pass**: 2,335 modules, no warnings |
| End-to-end tests | `npm run e2e` | **Pass**: 49 tests |

### Unit and integration tests

| Package | File | Tests | What it covers |
| --- | --- | --- | --- |
| `@sk/api-contracts` | `test/contracts.test.js` | 4 | Track, provider and command validators. A streamable track without streaming rights is rejected. |
| `@sk/music-engine` | `test/engine.test.js` | 35 | Every demo track passes the contract and has no streaming or download rights. Relationships are derived. Every language and decade is covered. Search covers artists, films, years with decade widening, moods, typos and Hinglish. Intent parsing covers English, Hindi (for example "गाना रोको" → pause) and Hinglish. Also covers clarification ("tum", duplicate versions), mood mix length and artist radio. |
| `@sk/web` | `src/features/slices.test.js` | 21 | Player queue, shuffle, repeat and volume rules. Library sanitisation and bounds. Family role permissions. Settings and admin whitelists. |
| `@sk/web` | `src/app/persistence.test.js` | 4 | Round-trip; never restoring a playing state; rejecting wrongly typed or tampered values; surviving corrupt JSON. |
| `@sk/web` | `src/app/routes.test.jsx` | 33 | Renders 28 route paths through the real router (including not-found states) with no React console errors. The auth forms validate and never claim to sign in. Play from search. An assistant command plays music. The create-playlist flow works. |

### End-to-end tests (production build, `vite preview`)

| Spec | Tests | What it checks |
| --- | --- | --- |
| `smoke.spec.js` | 28 | 27 routes load with a visible `h1`, no error boundary, and **zero console errors or uncaught page errors**. A deep link survives a hard reload. |
| `responsive.spec.js` | 9 | **No horizontal overflow** on 12 key pages at 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px, with no console errors. |
| `player.spec.js` | 3 | Play from a film page. The dock shows Pause. Space toggles. The full-screen player opens and closes with Escape. The queue opens. A Hinglish assistant command starts playback. Natural-language search shows "SK understood". |
| `accessibility.spec.js` | 4 | The skip link is the first tab stop and moves focus to `main`. The dialog traps focus and returns it to its trigger. `prefers-reduced-motion` shortens animations. The light theme applies. |
| `security.spec.js` | 5 | Four pages run under the **exact CSP from `vercel.json`** with no violations, including during playback. **No request leaves the origin**, and a typed password never reaches localStorage. |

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

## Not tested, or tested only partly

- **Browsers:** only Chromium/Chrome was automated. Firefox, Safari (macOS and iOS) and real Android devices were not tested.
- **Screen readers** (NVDA, VoiceOver, TalkBack) were not tested. The ARIA patterns follow WAI-ARIA practices but have not been verified with assistive technology.
- **Colour contrast** was not measured with an automated tool such as axe.
- **Lighthouse and Core Web Vitals** were not measured. Bundle sizes are in the build output.
- **Audio:** the Web Audio demo tone was exercised in the e2e runs, but whether it sounds right was not verified by ear in this run.
- **Media Session** wiring is present. Lock-screen and hardware-key behaviour was not verified on a device.
- **Vercel deployment** was not performed. The `vercel.json` CSP was verified locally through request interception, not on Vercel's edge.
- **The GitHub Actions workflow** (`.github/workflows/ci.yml`) has not been run on GitHub.

## Reproducing

```bash
npm ci
npm run lint
npm test
npm run build
npm run e2e        # uses local Chrome; PW_CHANNEL= npm run e2e uses bundled Chromium
```
