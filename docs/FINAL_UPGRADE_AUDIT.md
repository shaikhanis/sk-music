# Final upgrade audit (zero-budget phase)

An audit of SK Music as it stood after the premium upgrade (commits `bd193ba` and `4b82d2e` on `feature/sk-music-premium-upgrade`), before this phase. The last column records what this phase did about each problem. Every service used had to be free; see [PROVIDER_CAPABILITIES.md](PROVIDER_CAPABILITIES.md).

| Feature | Current status (before this phase) | Problem | Required improvement | Done in this phase |
| --- | --- | --- | --- | --- |
| Home | Personal greeting, recent plays, made-for-you mixes, region shelves from Apple's catalogue | No live charts. Everything that played in full needed YouTube's visible player. | Real charts. A free, full-length source that can play in the background. | iTunes Store charts for India, UAE, UK and US. Free Music (Internet Archive netlabels) added to the menu. |
| Search | SK catalogue, Apple's catalogue (songs, albums, artists), YouTube when a key is set; numbered, de-duplicated, cached | No free full-length results. Free-music queries needed paging and quota handling. | Add free releases with paging, caching and a busy state. | *Free full-length music* section in search (paged, cached 6 h, busy and retry states). Loads only when scrolled near, to save requests. |
| Explore | Moods, decades, languages, regions; Pakistani, Indian, regional and international pages | Missing: Indian indie, ghazals, devotional, classical, party, K-pop, J-pop, Arabic, Latin. Region pages had no charts. | More shelves from authorised metadata. | 9 new editorial shelves and 4 chart shelves. Region pages reordered so the chart comes first. |
| Artist page | SK artists plus Apple artists with albums, singles and a Wikipedia bio | None blocking | — | Unchanged |
| Movie page | 93 SK films with soundtrack and Apple cover art | Only SK's own films have a movie page; Apple has no "film" entity | Document it | Documented in KNOWN-LIMITATIONS |
| Album page | SK albums and Apple albums | None blocking | — | Unchanged, plus a new **free release** page with licence, source link and full-length songs |
| Music player | Play, pause, next, previous, seek, volume, mute, shuffle, repeat, queue, recent, favourites, playlists, mini and full-screen players, error states | Four source types needed clear labels: a free release had no label | Label every source and say what can play | *Free release* label and source panel (licence, link to the release). One audio element; no overlapping players. |
| Queue | Add, reorder, remove, play next, autoplay of similar songs | Not reachable by voice | Voice "add … to the queue" | Added `queue` intent |
| Background playback | Media Session (lock-screen controls), resume after the browser paused a song, a setting that prefers previews | Only 30-second previews could play with the screen off. Never tested on a phone. | A full-length background source; a real-device test plan for JioSphere | Full-length free releases play as audio files with Media Session controls. 10-scenario checklist in [BACKGROUND_PLAYBACK_TESTS.md](BACKGROUND_PLAYBACK_TESTS.md). **Not real-device verified.** |
| SK assistant | English, Hindi and Hinglish rule parser; follow-up questions; numbered answers | Missing: mood conversation, add to or remove from a playlist, queue, recommend, search by voice, play favourites, "who sings this". "Atif Aslam old songs" could fail silently. | All commands from the brief, without paid AI | All added and tested (see [SK_ASSISTANT_STATUS.md](SK_ASSISTANT_STATUS.md)). Artist fallback says what it plays instead. |
| Voice recognition | Tap to talk and hands-free "Hey SK" while the tab is visible (Web Speech API) | No keyboard way to wake SK. Wake word limits not stated in one place. | Keyboard activation; honest status | **K** opens SK, ready to type. A *Talk to SK* app shortcut. Status written up. |
| Playlists | Create, rename, reorder, share, follow; guest and account | Voice could not add to a named playlist | Voice add and remove | Added, with a "which playlist?" question when several names match |
| Favourites | Like, Liked Songs page, account sync | "Mere favourite songs play karo" was not understood | Parse it | Added |
| Mobile UI | Responsive 320 px and up, bottom navigation, mini-player, primary controls of 40 px or more | No install prompt, no offline notice | PWA install experience and offline state | Install card in Settings, offline banner |
| PWA | Not installable: no manifest, no service worker | Brief requires installability and an offline shell | Manifest, icons, a service worker with safe caching; never cache audio | Manifest, 4 icons (any and maskable), service worker that caches only SK's own code. API answers, audio, artwork and other sites are never cached. Tested offline in Chromium. |
| Deployment | Vercel; output `apps/web/dist`; strict CSP; production unchanged | New hosts need CSP entries; the service worker must never be cached stale | CSP for archive.org; `no-cache` for `sw.js` | Done in `vercel.json`, with tests |

## Discovery coverage (free metadata)

| Area | Source | Plays as |
| --- | --- | --- |
| Bollywood, Hindi, Punjabi, Marathi, Bengali, Tamil, Telugu, Malayalam, Kannada, Gujarati, Bhojpuri | SK catalogue and Apple's Indian storefront (editorial shelves, India chart) | Official YouTube upload (visible) or 30-second preview |
| Pakistani, Urdu, ghazals, sufi, qawwali | Apple's Pakistani storefront, editorial shelves (Coke Studio Pakistan and others) | YouTube or preview. Pakistan has no Apple chart. |
| Indian indie, devotional, classical, party, retro | New editorial shelves | YouTube or preview |
| Hollywood and English, Korean, Japanese, Arabic, Latin | Apple (US, UK and UAE charts, K-pop, J-pop, Arabic and Latin shelves) | Preview (or YouTube for SK catalogue songs) |
| Lo-fi, piano, jazz, ambient, hip-hop instrumentals, world fusion, electronic | Internet Archive netlabels | **Full length**, Creative Commons |
| Instrumental, focus, moods | SK moods plus free shelves | Mixed |

## What could not be done for free

- Full-length Bollywood, Pakistani or other label music as audio files, which would allow background play. No free provider is licensed for it. YouTube is visible-player only, and Apple offers previews only.
- An always-on "Hey SK" with the screen off. A browser cannot do it; it needs a native app.
- Real-phone verification. That needs a phone and you. The checklist is ready.
