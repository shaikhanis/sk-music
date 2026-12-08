# Known limitations

These are deliberate boundaries of the current build. The app labels each of them where it matters.

## Music and rights

- **Playback depends on provider keys and availability.** See [PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md).
  - 163 of the 182 catalogue songs play without any key, from a verified list of official uploads ([PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md#curated-official-uploads-no-api-key-needed)). The other 19 need `YOUTUBE_API_KEY`, and may still be unavailable if no official upload allows embedding. Pasted YouTube links play either way.
  - A label can remove or block a listed video at any time. The app then shows *Playback unavailable* (or searches, with a key) instead of playing something else. Run `npm run verify:videos` regularly.
  - Most catalogue songs are Bollywood or major-label recordings, so they can only resolve to official YouTube uploads. Jamendo carries independent CC music only.
  - The strict matcher prefers no result over a wrong one, so some songs that do have an official upload may still show as unavailable.
  - YouTube Data API quota (10,000 units a day by default) limits new lookups to about 95 a day before caching; each release sync uses about 101 units.
  - Jamendo's free API is for non-commercial use only.
  - Video owners can block embedding, and region restrictions apply.
- **YouTube player must stay visible.** It cannot play in the background, when you switch apps, or with the screen locked. YouTube's terms forbid it for embedded players, and phone browsers pause the video themselves. SK will not work around this. What SK does: when you come back to the page, a song the browser paused carries on by itself. Background play needs YouTube's own app (YouTube Premium) or a licensed audio provider; the lock-screen controls in `mediaSession.js` already work for licensed audio (Jamendo).
- **iPhone (and other strict browsers) need one tap on the video** the first time. The app says *Tap ▶ on the video*; after that, later songs start on their own. Android Chrome usually starts without it.
- **"Every song, new or old" needs `YOUTUBE_API_KEY`.** Without it, only the 163 curated catalogue songs and pasted YouTube links play. With it, any song can be searched (official uploads only), within YouTube's daily quota: about 95 searches a day before caching, unless Google grants more.
- **Jamendo was not tested live**: this network blocks api.jamendo.com.
- **Small, hand-entered catalogue** (182 tracks, 93 films). Unverifiable credits are left blank. It must be replaced by a licensed metadata source before a public launch.
- **Generated artwork only.** No official covers, posters or artist photos.
- **"Keep playing similar songs" picks from the SK catalogue only** (182 songs, 4 of them Punjabi), so in a long session it starts repeating earlier songs. With `YOUTUBE_API_KEY` it can also pick catalogue songs that have no verified upload yet, but it does not search YouTube for new songs (that would use up the daily quota).
- **"Trending" and "latest"** come from editorial scores and release years, not live listening data.

## Accounts and data

- **Accounts are off on the live site** until MongoDB Atlas and the environment variables are set. The site runs in guest mode until then. Accounts work locally and in tests against a real (in-memory) MongoDB.
- **No email verification** yet, and no Google sign-in or MFA.
- **Password-reset email** needs Resend credentials. Without them, the forgot-password page says so and no email is sent.
- **Rate limits are per function instance** on Vercel (in memory), so a determined attacker spread across instances gets more attempts. Argon2id and the account lockout still apply.
- **Sessions** store a browser/OS label only, never an IP address, so the device list is approximate.
- **Offline edits while signed in are not queued.** If a save fails, a message says so and the account is re-loaded.
- **Guest data stays on the device.** It is copied into an account only if you tick the box when signing in.

## Assistant and voice

- **Voice input uses the browser's speech service.** Chrome and Edge send the audio to Google or Microsoft to transcribe it; the consent notice says so. Firefox has no speech recognition, and the app says so.
- **Real speech recognition was not machine-tested.** Tests use a stand-in that fires the same browser events.
- **Hindi:** the browser returns Devanagari. Command words are understood directly, and names are transliterated for search. Unusual spellings may not match.
- **OpenAI interpretation** needs `OPENAI_API_KEY`. Without it, the on-device rule parser is used.
- **Replies are text only.** SK does not speak its answers.

## Family and admin

- **One family per person, up to 12 members.**
- **Guests see a fictional demo family room** (clearly labelled). Real family groups need an account.
- **Feature flags** are stored in the browser of the person who sets them, not on the server.
- **Moderation and complaints are not built.** There are no uploads or public comments to report yet.
- **Personal uploads are not available.** They need object storage, scanning and a copyright process.

## Platform

- **No offline mode or service worker.**
- **Touch targets:** compact secondary icon buttons are 32px, below the 44px guideline. Primary controls are 40px or more.
- **Automated testing in Chromium only.** See [TESTING.md](TESTING.md) for what was not tested.
