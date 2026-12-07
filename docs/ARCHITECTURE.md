# Architecture

## Principles

1. **Provider-independent.** UI components never know where music comes from. Each source registers a descriptor in the provider registry that declares what it can do: search, metadata, artwork, playback type, download and lyrics. The player and pages read those capabilities.
2. **Honest by construction.** Rights live in the data contract, not in UI copy. A track that claims to be streamable without a streaming licence fails validation.
3. **One playback service.** Exactly one module owns playback timing, the audio graph and Media Session. Redux holds intent (queue, play/pause, volume), and the service turns intent into sound.
4. **Explicit personalisation.** Mixes come from things the listener chose to do (likes, follows, mood choices) and from history only while that setting is on. Nothing is inferred about the listener.

## Packages

```
@sk/shared ──▶ @sk/api-contracts ──▶ @sk/music-engine ──▶ @sk/web
```

### `@sk/shared`
- **Taxonomy:** 14 moods (with Hinglish and Devanagari aliases), 11 languages (with native script), 12 genres, 8 decades (each with a visual tone) and energy levels.
- **Text utilities:** Unicode-aware `normalize`, `slugify`, durations, `editDistance`, a deterministic `hashString` and `seededRandom`, and `initials`.

### `@sk/api-contracts`
- `validateTrack`, `validateProvider` and `validateCommand`, plus `ok()` and `fail()` envelopes.
- The assistant command schema whitelists intents and parameters: query ≤ 200 characters, name ≤ 80, volume 0–1, repeat modes. This is the contract a Phase 5 LLM will have to satisfy.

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
| `assistant/resolvePlay.js` | Decides between playing now, asking a clarifying question (for example two versions of a song, or "tum"), and offering suggestions. |

## Web app (`apps/web`)

```
src/
  app/            store, persistence (localStorage, type-checked merge), router (lazy routes)
  features/       Redux slices: player, library, settings, ui, family, assistant, admin
  services/       engine singleton; streams/ (client for /api); playback/ (playbackService, controller,
                  sourceResolver, youtubeAdapter, audioAdapter, mediaSession)
  hooks/          useTrackActions, usePlayback, useGlobalShortcuts, useDocumentTitle
  components/     ui/ (primitives), layout/, player/, media/, artwork/, search/, assistant/, library/
  pages/          one folder per route; pages.css holds page layouts
  styles/         tokens.css (design tokens, themes), base.css
```

### State

- **Redux Toolkit** slices hold durable state and intent.
- The playback **position** is high-frequency, so it lives in the playback service and reaches React through `useSyncExternalStore`. This avoids re-rendering the store four times a second.
- **Persistence:** library, settings, family, feature flags and the queue are saved under one localStorage key, `sk-music-universe/v1`, debounced at 400ms.
  - On load, only known keys whose types match the defaults are accepted, so stale or tampered data cannot break the app.
  - Playing state is never restored, so nothing auto-plays on load.

### Playback service

- `initPlayback(store)` creates one **playback controller** over two adapters: `youtube_embed` (the official IFrame player) and `direct_audio` (one `HTMLAudioElement`). See [STREAMING.md](STREAMING.md).
- A `playToken` increment means "start the current track from zero". The controller resolves an authorised source, stops the previous adapter and loads the new one. Generation numbers discard stale lookups.
- The actual status (`resolving`, `buffering`, `playing`, `unavailable`, …) is stored in the `playback` slice. Position and duration come from the active adapter every 250ms.
- `<YouTubeStage>` renders the official player once, in the app shell. It floats above the dock and moves over the artwork slot in the full-screen player without re-creating the iframe.
- `mediaSession` publishes metadata (with provider artwork) and binds play, pause, previous, next and seek handlers.
- History is recorded only when real playback starts and `settings.rememberHistory` is on. Store writes from the controller are deferred with `queueMicrotask`, so the store's own subscriber is never re-entered.

### Routing and code splitting

- `createBrowserRouter` with an `AppShell` layout (rail, top bar, dock, overlays).
- Every page is `React.lazy`.
- Vendor code is split into `react`, `state-router` and `catalogue` chunks through Rolldown `advancedChunks`. In the current build, the entry chunk is 85 kB (28 kB gzip).
- `RouteError` is the error boundary. Unknown routes and unknown IDs render purposeful not-found states.

### Security posture

- The browser talks only to SK's own `/api` functions, which hold the provider keys (`YOUTUBE_API_KEY` and `JAMENDO_CLIENT_ID`) in server environment variables. Only the song title and artist are sent, with no personal data. The app stores no credentials. The auth forms clear the password from component state after validation, and an end-to-end test checks that no request leaves the origin and that the password never reaches localStorage.
- `vercel.json` ships a strict CSP: no inline scripts, and only YouTube's IFrame API, YouTube frames and Jamendo media are allowed beyond `'self'`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (microphone off until voice ships) and COOP. An end-to-end test runs pages under that exact CSP.
- React escapes all rendered text, and the app uses no `dangerouslySetInnerHTML`. User input is length-bounded in reducers and forms.
- Invite codes use `crypto.getRandomValues`. Admin emails are masked (DPDP data minimisation) and are fictional `example.com` samples.
- The admin console is not protected in Phase 1, and the UI says so in a banner. Real role-based access control, MFA and audit logging are server-side Phase 2 work.
