# Provider capabilities (zero-budget build)

Every outside service SK Music uses or considered, checked against the zero-budget rule: **no paid API, AI, hosting, database, speech or search service**. "Free" below always means a free tier with limits. None of these is unlimited.

Limits are those the providers published at the time of writing (December 2026). Providers change them, so check the linked pages before relying on a number. "Checked live" means a real request from the development machine succeeded. That machine sits behind a corporate DNS and TLS filter, so some providers could not be reached from it at all.

## Summary

| Provider | A. Discovery | B. Metadata | C. Artwork | D. Authorised playback | E. Background playback | In SK |
| --- | --- | --- | --- | --- | --- | --- |
| SK catalogue (own data) | Yes | Yes | Generated or Apple covers | Via the official YouTube upload of each song | No (YouTube rules) | Yes |
| Apple iTunes Search API | Yes | Yes | Yes (Apple covers, promotional use) | **30-second previews only** | Yes, previews are audio files | Yes |
| Apple iTunes Store RSS charts | Yes (top songs per country) | IDs only, details via Search API | Via Search API | Previews only | Yes (previews) | Yes, new |
| Internet Archive, netlabels collection | Yes | Yes | Yes (release image on archive.org) | **Full length**, Creative Commons | Yes, MP3 files | Yes, new |
| YouTube IFrame player | No | No | Thumbnails only in the player | Official uploads, in YouTube's visible player | **No** (YouTube terms) | Yes |
| Wikidata (P1651) + YouTube oEmbed | No | Official video id | No | Points to official uploads, verified by oEmbed and the matcher | No | Yes, new: keyless |
| YouTube Data API v3 | Yes, quota-limited | Yes | Thumbnails | Finds official uploads to embed | No | Yes, when `YOUTUBE_API_KEY` is set. **Not set on production (checked 2026-12-08).** |
| Jamendo API | Yes | Yes | Yes | Full length, Creative Commons | Yes, audio files | Code present; needs a free client ID; not reachable from the dev network |
| Wikipedia / Wikimedia Commons | Artist pages | Artist summaries | Artist photos with licence and credit | No | n/a | Yes |
| Audius API | Yes | Yes | Yes | Full length, where the artist allows streaming | Yes, audio files | **Not integrated** (see below) |
| Free Music Archive | n/a | n/a | n/a | n/a | n/a | **Not integrated**: no public API |
| MusicBrainz + Cover Art Archive | No (metadata database, not discovery) | Yes | Cover Art Archive, mixed rights | No | n/a | **Not integrated** |

What this means for listeners:

- **Bollywood, Pakistani, Punjabi, regional and international hits:** found through Apple's catalogue and charts. They play as **30-second previews**, or in full through the **official YouTube upload** in YouTube's visible player. No free provider licenses these recordings in full as audio files.
- **Free full-length music that keeps playing with the screen off:** comes from Internet Archive netlabels. These are independent artists, mostly lo-fi, electronic, ambient, jazz, hip-hop instrumentals and world fusion. They are not film songs.

## Per provider

### Apple iTunes Search API

- **Free?** Yes. No key, no account, no credit card.
- **Limits:** about 20 requests a minute per IP address (Apple's documentation). SK caches answers on the server for 12 hours and at Vercel's CDN, and loads shelves only when they scroll into view.
- **Usage permission:** Apple's affiliate and marketing terms allow searching the catalogue and playing previews **to promote the music**. Each preview is labelled *Preview · 30 s* and links to the full song on Apple Music. A commercial launch should confirm this use with Apple.
- **When the quota runs out:** Apple answers HTTP 403. SK shows *Apple's catalogue is busy* with a *Try again* button. Nothing breaks, and catalogue songs still play.
- **Checked live:** yes (search, lookup and preview audio).

### Apple iTunes Store RSS charts (`itunes.apple.com/<country>/rss/topsongs/…/json`)

- **Free?** Yes. No key, no card.
- **Limits:** not published. SK fetches each chart at most once every 3 hours per server instance, and Vercel's CDN caches the answer for 3 hours.
- **Usage permission:** a public promotional feed from Apple, under the same terms as the Search API.
- **Countries:** India, UAE, UK and US return 50 songs each (checked live). **Pakistan returns an empty chart**, so SK says so and plays the India chart instead.
- **Risk:** this is Apple's older feed format and Apple could retire it. If that happens, the four chart shelves show *Try again*, and everything else is unaffected.
- **When it fails:** the shelf shows an error and a retry button.

### Internet Archive (archive.org), netlabels collection

- **Free?** Yes. No key, no account, no card.
- **Limits:** no fixed published quota. The Archive asks API users to keep request rates modest and to identify themselves. SK sends a generic client name (no personal details), caches searches and releases for 12 hours on the server, and Vercel's CDN caches them for 6 to 12 hours.
- **Usage permission:** SK uses **only the curated `netlabels` collection**, where labels publish their own releases under the Creative Commons licence they chose. Open-upload collections are excluded on purpose: during testing they contained film songs wrongly labelled "public domain". Every release and song shows its licence, artist and a link to the release. Most licences are non-commercial (NC), so SK marks each song "not for commercial use" and offers no downloads.
- **Playback:** full-length MP3 files played by SK's own audio element. They work with the lock screen and keep playing with the screen off, where the browser allows it.
- **When the quota runs out:** the Archive answers 429 or 503. SK shows *The Internet Archive is busy* with a retry button.
- **Checked live:** yes (search, release metadata, and audio served with HTTP 206 and `audio/mpeg`).

### YouTube IFrame player (embeds)

- **Free?** Yes. No key is needed to embed.
- **Usage permission:** YouTube's API Services terms. SK shows **official uploads only**, in YouTube's own player, kept visible.
- **What SK never does** (all forbidden by YouTube's terms): extract or convert audio, hide the player, skip or block ads, or keep an embedded video playing in the background.
- **Background:** phone browsers pause embedded video when the screen goes off. SK does not work around this. When the listener returns, a song the browser paused carries on by itself.

### Wikidata (keyless pointer to official videos)

- **Free?** Yes. No key, no account, no card. Data is CC0.
- **Used for:** finding *which* YouTube video is a song's official upload, for songs outside SK's curated list (for example Apple search results), when there is no `YOUTUBE_API_KEY`. Wikidata records official music videos as property P1651.
- **Never trusted alone:** each video is checked through YouTube's public oEmbed (it must be public and embeddable), and the player accepts it only if the strict matcher agrees: same title, no cover, remix or other version, and an official channel (the artist's Topic or own channel, VEVO, or a record label naming the artist or film).
- **Limits:** no fixed quota. Wikimedia asks for a descriptive User-Agent and modest rates. SK sends a generic client name and caches each answer for a day on the server and at the CDN. When Wikidata is busy (429), SK skips this step and goes on to the next one.
- **Coverage (checked live 2026-12-08):** 7 of 30 songs that previously played only previews now play in full, including Munni Badnaam Hui (Dabangg, T-Series), Pasoori and Afreen Afreen (Coke Studio Pakistan), Fix You, Someone Like You, Titanium and Bohemian Rhapsody. The other 23 have no official video recorded there, among them Kesariya, Tere Mast Mast Do Nain, Chaleya, Satranga and Srivalli. **Those need `YOUTUBE_API_KEY`.**

### YouTube Data API v3 (optional)

- **Free?** Yes. It needs a Google Cloud project and an API key. **Google does not ask for a credit card for this API.**
- **Limits:** 10,000 quota units a day by default. A search costs 100 units, so about 95 new searches a day; cached results cost nothing.
- **When the quota runs out:** Google answers 403 `quotaExceeded`. SK falls back to its verified list of official uploads (163 of 182 catalogue songs need no key), and the Provider Health page shows *Daily quota used up*.
- **Status:** works when `YOUTUBE_API_KEY` is set in Vercel. It answers 403 without one.

### Jamendo API

- **Free?** Yes for **non-commercial** use, with a free `client_id` from Jamendo's developer portal. No card.
- **Limits:** a monthly request cap applies to the free tier. Check the developer portal for the current number; it was not verified here.
- **Usage permission:** independent artists under Creative Commons, with attribution.
- **Status:** the provider code exists from an earlier phase, but **this network blocks api.jamendo.com**, so it was not tested live. Setting `JAMENDO_CLIENT_ID` in Vercel turns it on.

### Wikipedia and Wikimedia Commons

- **Free?** Yes. No key, no card.
- **Limits:** no fixed quota; Wikimedia asks for a descriptive User-Agent and a reasonable request rate. SK caches artist summaries.
- **Usage permission:** text under CC BY-SA. Each photo carries its own licence (CC or public domain), and SK shows the photo's credit.

### Audius API: not integrated

- **Free?** Yes. Its API is open and keyless (an app name is requested).
- **Why not integrated:**
  1. This network blocks Audius, so nothing could be verified.
  2. Audius serves audio from many third-party content nodes on changing domains, which conflicts with SK's strict Content Security Policy (it lists every media host by name).
  3. The catalogue is mostly independent electronic and hip-hop, which the Internet Archive netlabels already cover.
- **What it would take:** test from an unfiltered network, add the stream host the API returns (or play through Audius's redirect endpoint) to `media-src`, and add an adapter like `providers/archive.js`.

### Free Music Archive: not integrated

FMA no longer offers a public API. Many FMA releases are also mirrored on the Internet Archive, which SK now uses.

### MusicBrainz and Cover Art Archive: not integrated

- **Free?** Yes. No key. The limit is **1 request a second per IP**, with a meaningful User-Agent.
- **Why not integrated:** MusicBrainz is a metadata database, not a source of music to play, and SK already gets credits from Apple. Cover Art Archive images are uploaded by users and their reuse rights are not guaranteed, so they do not meet SK's rule of using only authorised artwork. This network also blocks MusicBrainz.

## Services that are not music providers

| Service | Free tier | Card needed? | When the free limit is reached |
| --- | --- | --- | --- |
| Vercel Hobby (hosting, functions, CDN) | Yes. **Personal, non-commercial use only.** Monthly bandwidth and function limits apply. | No | Vercel limits or pauses the project until the next cycle. With no card on file, nothing is charged. |
| MongoDB Atlas M0 (accounts, optional) | Yes. 512 MB shared cluster. | No | Writes stop when storage is full. Accounts are off on the live site until it is configured. |
| Resend (password-reset email, optional) | Yes. A small daily and monthly email allowance. | No | Emails stop for the rest of the day or month. The reset page says email is not available. |
| Browser speech recognition (Web Speech API) | Free in the browser | No | No published quota. Chrome and Edge send the audio to Google or Microsoft; the consent notice says so. |
| Browser speech synthesis | Free, on the device | No | n/a |
| OpenAI (optional assistant interpreter) | **Paid: not used.** | n/a | Off. SK's own rule-based parser handles every command. |

## Rules SK follows for every provider

- Never invent songs, links or artwork. An empty result is shown as empty.
- Show the source on every song: catalogue, Apple preview, YouTube official upload, or free release (with its licence).
- Keep secrets out of the browser. YouTube and Jamendo keys live in Vercel environment variables and are never sent to the page or shown in health checks.
- Identify the client with a generic name only: `SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)`.
- Cache answers so a busy provider costs as few requests as possible. A provider that refuses shows a plain error with a retry button, never someone else's song.
