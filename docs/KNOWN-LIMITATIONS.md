# Known limitations

These are deliberate boundaries of the current build. The app labels each of them where it matters.

## Music and rights

- **Playback depends on provider keys and availability.** See [PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md).
  - 163 of the 182 catalogue songs play without any key, from a verified list of official uploads ([PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md#curated-official-uploads-no-api-key-needed)). The other 19 need `YOUTUBE_API_KEY`, and may still be unavailable if no official upload allows embedding. Pasted YouTube links play either way.
  - A label can remove or block a listed video at any time. The player then tries the next official upload, then skips to the next song with a short message; if nothing in the queue can play it says *This song can’t be played right now* (with *Try another version* and *Skip*) instead of playing something else. Run `npm run verify:videos` regularly.
  - Most catalogue songs are Bollywood or major-label recordings, so they can only resolve to official YouTube uploads. Jamendo carries independent CC music only.
  - The strict matcher prefers no result over a wrong one, so some songs that do have an official upload may still be skipped or play as a labelled 30-second preview.
  - YouTube Data API quota (10,000 units a day by default) limits new lookups to about 95 a day before caching; each release sync uses about 101 units.
  - Jamendo's free API is for non-commercial use only.
  - Video owners can block embedding, and region restrictions apply.
- **YouTube player must stay visible.** It cannot play in the background, when you switch apps, or with the screen locked. YouTube's terms forbid it for embedded players, and phone browsers pause the video themselves. SK will not work around this. When Now Playing is closed, the video stays on screen as a floating card (at least 200×200 px) that can be dragged to a corner or made smaller, and closed only while paused. When you come back to the page, a song the browser paused carries on by itself, and a one-time note on phones says *YouTube songs pause when the screen turns off; free songs keep playing*. Free (ad-free) songs are audio files and keep playing with lock-screen controls. Background playback on real phones has **not** been tested yet.
- **iPhone (and other strict browsers) need one tap on the video** the first time. The app says *Tap ▶ on the video*; after that, later songs start on their own. Android Chrome usually starts without it.
- **"Every song, new or old" needs `YOUTUBE_API_KEY`.** Without it, only the 163 curated catalogue songs, free sources and pasted YouTube links play in full; other songs play the labelled 30-second preview as the last resort. With it, any song can be found (official uploads first), within YouTube's daily quota: about 99 searches a day, reduced by caching.
- **Jamendo was not tested live**: this network blocks api.jamendo.com.
- **Small, hand-entered catalogue** (182 tracks, 93 films). Unverifiable credits are left blank. Beyond it, search, region pages and artist pages use Apple's public catalogue (iTunes Search API) for metadata, so songs, albums and artists from India, Pakistan and elsewhere can be found. That is metadata only: such a song plays in full only from an authorised source SK can find (an official YouTube upload, which needs `YOUTUBE_API_KEY` for search), otherwise as Apple's 30-second preview, otherwise not at all.
- **Most songs outside SK's catalogue need `YOUTUBE_API_KEY` to play in full.** Production has no key (checked 2026-12-08). Without it, SK finds full songs from free sources, its curated list (163 of 182 catalogue songs) and official videos recorded on Wikidata (verified through oEmbed and the strict matcher). Other songs play Apple's 30-second preview, labelled *Preview*, as the last resort (listeners can turn previews off in Settings). In a live check, 23 of 30 popular songs had no keyless full version, among them Kesariya and Tere Mast Mast Do Nain.
- **Search can only play what Apple's catalogue lists.** For example, Apple's India and Pakistan storefronts do not carry the original Coke Studio "Pasoori" (checked 2026-12-08): only covers, lo-fi, acoustic, karaoke and remix versions. SK will not play the official Coke Studio video for those other recordings, so searching "pasoori" finds no full-length original. Adding the song to SK's catalogue, or `YOUTUBE_API_KEY` search, would fix this.
- **Apple previews are 30 seconds.** They play only when no full version can be found, are labelled *Preview* in the player and the song details, and are never presented as the full song. Apple's terms allow previews for promoting the music; a commercial launch should confirm the use with Apple (or move to a licensed streaming partner).
- **Apple's catalogue API is rate-limited** to about 20 requests a minute per IP. SK caches answers on the server (12 hours) and at the CDN, and shelves load only when scrolled into view; a busy minute shows *Too many requests right now* and a retry button.
- **Artwork and photos.** 157 of 182 catalogue songs and 90 of 93 films have Apple cover art; the rest keep SK's generated covers. 125 artists have a freely licensed Wikimedia Commons photo with its credit; others show a monogram. Matches were made by a strict matcher and spot-checked (12 of 12 correct), but a wrong match is still possible. Re-run `node scripts/enrich-catalogue.mjs` to refresh.
- **Some networks block Apple's image CDN** (`mzstatic.com`), for example corporate DNS filters. Covers then fall back to generated art. This happened on the development network, so cover art was verified by URL and API response there, not on screen.
- **"Keep playing similar songs" picks from the SK catalogue only** (182 songs, 4 of them Punjabi), so in a long session it starts repeating earlier songs. With `YOUTUBE_API_KEY` it can also pick catalogue songs that have no verified upload yet, but it does not search YouTube for new songs (that would use up the daily quota).
- **"Trending" and "latest"** come from editorial scores and release years, not live listening data, except the four **chart shelves** (India, UAE, UK, US), which are Apple's iTunes Store top songs, refreshed every 3 hours. Apple publishes no chart for Pakistan; SK says so and offers the India chart. The chart feed is Apple's older format and could be retired.
- **Free Music is not film music.** Full-length songs that play with the screen off come from Internet Archive **netlabels**: independent lo-fi, electronic, ambient, jazz, hip-hop and world fusion under Creative Commons. Most licences are non-commercial. Open-upload collections are excluded, because their licence labels are unreliable (film songs marked "public domain" were found). Release images on archive.org are chosen by the uploader.
- **Film pages exist only for the 93 SK films.** Apple's catalogue has no "film" entity, so soundtracks found online appear as albums.
- **Not integrated:** Free Music Archive, ccMixter, Openverse and MusicBrainz. See [PROVIDER_CAPABILITIES.md](PROVIDER_CAPABILITIES.md).

### Full songs on tap, mobile player and redesign (December 2026)

- **Bollywood, Punjabi and Hollywood hits are not on free APIs.** Audius, Jamendo and Internet Archive netlabels carry independent music. Film and label songs play through YouTube's official player (with YouTube's ads) or, as a last resort, the 30-second preview.
- **The free sources can be down or blocked.** On the development network Audius answers *504* (blocked). SK waits at most 4 seconds for free sources, and a source that is down is skipped for 10 minutes, so it never slows every song.
- **One floating video card.** Its size and corner are remembered on the device. It cannot be removed while a YouTube song plays (YouTube's terms); pause first, then close it.
- **"Watch on YouTube" is not offered.** Nothing in the main flows opens YouTube or a new tab; licence credits in song details (Creative Commons, Wikipedia) still link to their source.
- **Phone testing:** the 390×844 and 360px layouts were tested in desktop Chromium's phone emulation only, not on a real phone or JioSphere.
- **Machine limits during e2e:** the local Playwright suite runs one Node process for pages, the API and lookups. On a 4-core laptop with little free memory, run it with `--workers=1`; parallel workers time out.

### YouTube fallback and free sources (December 2026)

- **YouTube ads cannot be removed.** Songs that play through YouTube's official player may show YouTube's ads. SK never blocks, skips or hides them. Free licensed sources (Jamendo, Audius, Internet Archive) play ad-free and are labelled "Ad-free".
- **YouTube may stop with the screen off.** Embedded YouTube pauses when a phone locks or the tab is hidden; SK shows a note on phones. Ad-free audio keeps playing in the background.
- **About 99 YouTube searches a day** on the free quota (10,000 units). SK caches every answer on the server and on the device (30 days when found, the longest YouTube's API policies allow without refreshing), so each song costs at most one search a month; near the limit only cached songs play. Google can raise the quota on request.
- **Without `YOUTUBE_API_KEY`**, songs that are only on YouTube fall back to the labelled preview, or SK says it couldn’t find a full version; the curated uploads, free sources and pasted links still work. Setup details appear only in the admin console, never to listeners.
- **Free-text YouTube requests** prefer official channels, but if no official upload matches, the best remaining result (never a cover, remix, karaoke or other version unless asked for) can play. Catalogue songs still accept official channels only.
- **Audius** could not be reached from the development network (TLS blocked), so its live answers are untested here; its response shape follows Audius's documentation and is covered by mocked tests. Audius streams may be redirected to content nodes outside `*.audius.co`, which the Content Security Policy blocks; then SK tries the next source.
- Without `MONGODB_URI`, the resolve cache and the quota counter live in each server instance's memory, so separate Vercel instances count separately.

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
- **Spoken replies use the device's voices** (`speechSynthesis`). Quality and the Hindi voice depend on the phone or computer; some devices have no Hindi voice and read Devanagari poorly.
- **"Hey SK" works only while the SK tab is open and visible.** Browsers stop the microphone in the background or with the screen locked, and Chrome and Edge send what the microphone hears to their speech service while hands-free is on. A true always-on wake word needs a native app. See [VOICE_AND_WAKE_WORD.md](VOICE_AND_WAKE_WORD.md).
- **No lyrics.** SK shows lyrics only from a licensed lyrics provider, and none is connected.

## Family and admin

- **One family per person, up to 12 members.**
- **Guests see a fictional demo family room** (clearly labelled). Real family groups need an account.
- **Feature flags** are stored in the browser of the person who sets them, not on the server.
- **Moderation and complaints are not built.** There are no uploads or public comments to report yet.
- **Personal uploads are not available.** They need object storage, scanning and a copyright process.

## Platform

- The wake word works only while SK's tab is open and on screen, never with the screen off or the browser closed.

- **Offline: the app opens, music does not play.** After one visit, the installed app or the browser opens SK's pages offline with your library, playlists and settings, and a notice says songs need a connection. No audio, artwork or API answer is ever stored by the service worker. Tested in Chromium's simulated offline mode only.
- **Installing (PWA)** works where the browser offers it: Chrome, Edge and Samsung Internet show an *Install* button in Settings; on iPhone, use Share › Add to Home Screen. Whether JioSphere offers installation was not tested; installing from Chrome works on Android.
- **Touch targets:** on touch screens, buttons and tabs are at least 44px. With a mouse, some secondary icon buttons stay 32px.
- **Automated testing in Chromium only.** See [TESTING.md](TESTING.md) for what was not tested.
