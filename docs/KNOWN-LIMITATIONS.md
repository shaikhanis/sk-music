# Known limitations — Phase 1

These are deliberate boundaries of a static prototype. The app labels each of them where it matters.

## Music and rights
- **Playback depends on provider keys and availability.** See [STREAMING.md](STREAMING.md).
  - Without `YOUTUBE_API_KEY`, catalogue songs cannot be looked up and show *Playback unavailable*. Pasted YouTube links still play.
  - Most catalogue songs are Bollywood or major-label recordings, so they can only resolve to official YouTube uploads. Jamendo carries independent CC music only.
  - The strict matcher prefers no result over a wrong one, so some songs that do have an official upload may still show as unavailable (for example unusual title spellings or missing label channels).
  - YouTube Data API quota (10,000 units a day by default) limits new lookups to about 95 a day before caching.
  - Jamendo's free API is for non-commercial use only.
  - Video owners can block embedding, and region restrictions apply.
- **YouTube player must stay visible.** It floats above the player (360×203 on desktop, full width × 200px on mobile) and cannot play in the background or with the screen locked. That is a YouTube policy, not a bug.
- **Jamendo was not tested live** in this environment, because this network blocks api.jamendo.com. Its code path is covered by unit tests only.
- **Small catalogue.** It holds 182 tracks, 93 films and 98 performing artists across 10 languages (1955–2024).
  - Most are Hindi (131) and English (29). Regional languages have only 1–4 songs each.
  - Film pages list only the songs that are in the demo catalogue.
- **Metadata accuracy.**
  - Credits were entered by hand for the demo. Unverifiable credits were left blank (17 tracks without composer, 17 without lyricist, 1 without year) rather than guessed.
  - Before any public launch, the data must be replaced by a licensed metadata source.
- **Generated artwork only.** There are no official covers, posters or artist photos.
- **Editorial notes** on 26 featured artists are short SK-written descriptions, not licensed biographies.
- **Popularity, "trending" and "latest"** come from static editorial scores and release years, not live listening data.

## Accounts, data and sync
- **No accounts.**
  - Login and Register validate input locally and then say plainly that no account was created.
  - Google sign-in is disabled.
- **Single device.** Library, playlists, history, family room and settings live in this browser's localStorage. Clearing site data erases them. Nothing syncs.
- **Share links** copy an in-app URL. Other people see only editorial content, not your private playlists.
- **Data export and account deletion** are not available yet; they need accounts (Phase 2). "Reset demo data" in Settings clears everything stored locally.

## Assistant and personalisation
- **Rule-based parser, not an LLM.**
  - It understands common English, Hindi (Devanagari) and Hinglish phrasings.
  - Unusual phrasing falls back to search suggestions.
- **No voice input.** The mic button explains that voice arrives in Phase 5.
- **No audio analysis.** Mood mixes use editorial mood and energy tags.

## Family room and admin
- **Simulated household.** The family room is a fictional demo household.
  - Roles are enforced in the UI and reducers only.
  - Invite codes are random but cannot be redeemed.
  - "Viewing as" exists to demonstrate permissions.
- **The admin console is open to anyone** and says so in a banner. It shows live catalogue statistics and the provider registry. Users, logs and API monitoring are labelled sample data, and feature flags change only this browser.

## Platform
- **Uploads:** personal uploads are not available (Phase 4).
- **Offline:** no offline mode or service worker.
- **Touch targets:** compact secondary icon buttons (track rows, queue, dock) are 32px, below the 44px touch guideline. Primary controls are 40px or more.
- **Testing coverage:** automated in Chromium only. See [TESTING-REPORT.md](TESTING-REPORT.md) for what was not tested.
- **Bootstrap 5:** only Bootstrap's reboot and utilities are loaded. Swiper and axios from the original stack were intentionally not added: carousels use native CSS scroll-snap, and Phase 1 makes no HTTP calls.
