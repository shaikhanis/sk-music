# Provider integration: hybrid music streaming

SK plays a song only from an **authorised source**:

| Playback type | Provider | How it plays | Needs |
| --- | --- | --- | --- |
| `youtube_embed` | YouTube | YouTube's official IFrame Player API, in a visible player with YouTube's branding, controls and ads | Nothing for the 163 catalogue songs with a verified official upload, or for a pasted link. `YOUTUBE_API_KEY` (server) to *find* videos for the rest and for new releases |
| `direct_audio` | Jamendo | One `HTMLAudioElement` streaming the provider's own Creative Commons file | `JAMENDO_CLIENT_ID` (server) |
| `direct_audio` | Audius | The same audio element, streaming Audius's own stream endpoint for tracks the artist made streamable | Nothing (requests name the app: `app_name=SKMusic`) |
| `direct_audio` | Internet Archive | Free netlabel releases (Creative Commons), on the Free Music pages | Nothing |
| `none` | SK catalogue | Not playable by itself. Resolved to one of the above, or shown as **Playback unavailable** | — |

SK never extracts or downloads YouTube audio, never creates media URLs for YouTube, never hides the YouTube player while it plays, never bypasses DRM, and **never plays a different recording in place of the one chosen**.

## Resolution order: `resolveTrack`

`packages/music-engine/src/playback/resolveTrack.js` fixes one order for every song, used by the web player (`apps/web/src/services/playback/sourceResolver.js`):

1. **catalogue** — a source already verified for this song: the curated official YouTube upload, or a track that carries its own licensed audio.
2. **free** — the artist's own full-length recording from a free licensed provider: Jamendo (with `JAMENDO_CLIENT_ID`) or Audius (verified artist account only). Internet Archive netlabel releases play as themselves from the Free Music pages. Shown with an **Ad-free** badge and the licence.
3. **youtube** — YouTube's official IFrame player: the official video Wikidata records (no key), then a YouTube Data API search through `selectSource`, then the same results ranked by `rankYouTubeResults` (official channels only for catalogue songs). Up to three ranked **alternates** come with the choice; if YouTube refuses the embed (`onError` 101/150), the player tries the next one in the same page. Shown with a **Plays with ads (YouTube)** badge.
4. Otherwise Apple's labelled **30s preview** is offered, or *Playback unavailable* with an **Open on YouTube** link as the last resort.

The first tier that resolves wins, so free audio never spends YouTube quota. When nothing resolves, the most useful reason is reported: `quota_low` / `quota_exceeded`, `youtube_disabled`, `not_configured` (shows the "add `YOUTUBE_API_KEY`" hint), `network_error`, `no_authorized_match`.

### Any song by name (`/api/youtube/resolve`)

For a request that no catalogue knows ("Zqx chalao", by voice or typed to SK), `GET /api/youtube/resolve?q=` returns `{videoId, alternates, title, channel, resolvedAt, tracks}`:

- **Normalised query** (`normalizeSongQuery`): lower case, filler and Hinglish play verbs removed (`play`, `chalao`, `baja do`, `laga do`, `sunao`, `play kar do`, `gaana`…). "Kesariya chalao" and "play kesariya please" share one cache entry.
- **Search:** `search.list` with `type=video`, `videoEmbeddable=true`, `videoCategoryId=10` (Music), `maxResults=8`, then `videos.list` for duration and embeddability.
- **Ranking** (`rankYouTubeResults`): official channels first (Topic, VEVO, T-Series, Sony Music India, Zee Music, Saregama, Tips, Think Music, Coke Studio and other labels, or the artist's own channel named in the request); every word of the request should appear; covers, remixes, karaoke, lyric re-uploads, reactions, slowed/8D/lo-fi edits, status clips and shorts are pushed out unless the request names them; anything under 1.5 or over 12 minutes is dropped. An unverified channel can still win for a free-text request when no official upload matches, after every penalty.
- **Quota guard:** answers are cached on the server (MongoDB collection `yt_resolutions` when `MONGODB_URI` is set, otherwise a bounded in-memory cache) for **30 days when found, 30 minutes when not**, and in the browser's `localStorage` with the same lifetimes. A daily counter (`yt_quota` in MongoDB, or per instance) adds 101 units per search; at **90 %** of `YOUTUBE_DAILY_QUOTA` (default 10,000) only cached answers are served, with the message "SK has used today's free YouTube searches…". Each client may start **10 new searches a minute**. YouTube is searched only on submit or a voice command, never per keystroke.
- **No key:** `503 provider_not_configured` with the hint to add `YOUTUBE_API_KEY`. The catalogue, free sources and pasted YouTube links keep working.

## How a song is played

```
Redux (queue, play/pause, volume)
   │ playToken / isPlaying changes
   ▼
playback controller ── resolve(trackId) ──► source resolver ──► /api/providers
   │                                         │                  /api/youtube/search
   │                                         │                  /api/jamendo/search
   │                                         ▼
   │                                   selectSource(song, candidates)
   │                                   strict authorised-match rules
   ▼
exactly one active adapter
   ├─ youtubeAdapter  → official IFrame player in <YouTubeStage>
   └─ audioAdapter    → single HTMLAudioElement
   │ events: loading · buffering · playing · paused · ended · error · blocked
   ▼
Redux `playback` slice (status, provider, reason, message) → dock, full-screen player, badges
```

- **One controller, one active adapter.** Starting any track first stops the previous adapter. Every lookup carries a generation number, so a slow lookup can never start audio over a newer choice. Events from a stopped adapter are ignored.
- **Status** lives in `state.playback`: `idle`, `resolving`, `loading`, `buffering`, `playing`, `paused`, `stopped`, `ended` or `unavailable`, plus `reason` and `message`.
- **Position and duration** come from the active adapter. They reach React through `useSyncExternalStore`, not Redux.
- **Queue rules:** next, previous, shuffle and repeat are unchanged. On auto-advance, unplayable songs are skipped, at most once round the queue. A song you pick yourself is never skipped; it shows *Playback unavailable*.
- **Controls inside the YouTube player** (play and pause) are mirrored back into SK's state.
- **History** is written only when real playback starts, and only if *Remember listening history* is on.
- **Autoplay blocked** (for example on iOS): the player shows *Press play to start the recording*.

## Choosing a recording: `selectSource`

`packages/music-engine/src/playback/selectSource.js` accepts a candidate only if all of the following hold:

1. **Same song.** Every significant title word matches. Hinglish spelling variants (`to`/`toh`, `hai`/`hain`) are tolerated.
2. **Not another version.** Covers, karaoke, remixes, club mixes, BPM/fitness edits, lo-fi, slowed, sped-up, reverb and 8D edits, instrumentals, unplugged, live, reprise, sad and "Taylor's Version" re-recordings, 1-minute clips, jukeboxes, mashups, medleys, reactions and shorts are rejected, and so is a version labelled in brackets with a different language than the song's (a dub). They are accepted only if the catalogue title itself says so. Official lyric videos are accepted.
3. **Official evidence.** One of:
   - a YouTube auto-generated "*Artist* - Topic" channel, or the composer's "- Topic" channel (label-distributed soundtracks);
   - the artist's VEVO channel;
   - the artist's own channel: the channel name must **be** the artist's name ("Adele", "Arijit Singh Official"). Channels that only contain the name, such as "Arijit Singh Hits" or "Kishore Kumar fans", are not accepted;
   - a known label channel (T-Series, Sony Music India, Zee Music, Saregama and others) *and* the artist or film named in the title;
   - a Jamendo upload by the same artist;
   - an Audius upload by the same artist from an account Audius has **verified**.
4. **Plausible length.** The duration is within 0.5×–2.2× of the catalogue duration, which rejects shorts and compilations. Closer durations score higher.

Ties go to licensed direct audio. If nothing passes, the answer is `unavailable / no_authorized_match`. Results are cached in the browser: resolved for 7 days, unavailable for 1 day.

## Curated official uploads (no API key needed)

`packages/music-engine/src/playback/officialVideos.js` maps **163 of the 182** catalogue songs to an official, embeddable YouTube upload of that exact recording: mostly the label-distributed "*Artist* - Topic" upload, otherwise the artist's own channel or a record label's channel.

- **How the list was made.** Candidate videos came from web searches. `scripts/verify-official-videos.mjs` kept only videos that YouTube's public oEmbed endpoint reports as public and embeddable *and* that pass `selectSource` above for the song. Every pick was then reviewed by hand; two that passed the rules but were the wrong song or album version are rejected in the script.
- **At play time** the resolver checks the entry again through `/api/youtube/oembed` and the same matcher. If the video was removed, made private, blocked from embedding or moved to an unofficial channel, it is not used: SK falls back to search (with a key) or shows *Playback unavailable*. If the check itself cannot run (offline, SK's rate limit, YouTube answering 429 or 5xx), the verified ID is used as is; YouTube's own player reports a removed video.
- **Re-check the list** with `npm run verify:videos` (exits 1 if any entry fails). Labels sometimes delete or re-upload videos, so run it before a release and periodically.
- **Not covered (19 songs):** no official upload that allows embedding was found, or the search budget ran out before they were searched: Mere Khwabon Mein, Ajeeb Dastan Hai Yeh, Gun Guna Rahe Hain Bhanware, Ae Mere Humsafar, Mile Sur Mera Tumhara, Badtameez Dil, London Thumakda, Tumi Jaake Bhalobasho, Srivalli, Chaleya, Satranga, Chinna Chinna Aasai, Uyire Uyire, Shree Hanuman Chalisa, Love Story, Fix You, Someone Like You, Titanium, Bohemian Rhapsody. With `YOUTUBE_API_KEY` they are looked up by search; otherwise they show *Playback unavailable*.
- Many labels block embedding of their "video song" uploads, so those can never play on another website; the Topic uploads usually allow it.

## Any other song: YouTube search (needs `YOUTUBE_API_KEY`)

On the Search page, **Search YouTube for "…"** (below the catalogue results) asks `/api/youtube/search` for up to 10 videos. When the catalogue has no match, it runs by itself. Only **official uploads** are shown (`isOfficialUpload` in `selectSource.js`):

- the artist's "- Topic" channel, a VEVO channel, or a known label channel (T-Series, Saregama, Zee Music, Sony Music India, Speed Records, White Hill, Geet MP3, Saga Music, Jass Records, Humble Music, Tips Punjabi and others);
- not a cover, remix, slowed/reverb, lyric video, short, jukebox or other version;
- between 1 and 15 minutes long.

The page says how many uploads were left out. Each search costs 100 of the default 10,000 daily quota units, about 95 searches a day; results are cached for 24 hours. Google can grant more quota on request.

## Server functions (`api/`)

The provider lookups below are small standalone functions. The SK API (`/api/v1`, see [ARCHITECTURE.md](ARCHITECTURE.md)) uses the same normalisers for its own music endpoints and the release sync.

Vercel deploys them as serverless functions. The Vite dev and preview servers mount the same handlers (`apps/web/vite/apiPlugin.js`).

| Route | Purpose | Key |
| --- | --- | --- |
| `GET /api/providers` | Which providers are configured (booleans only) | — |
| `GET /api/youtube/search?q=&limit=` | Data API `search.list` (embeddable, music category, region IN) plus `videos.list` | `YOUTUBE_API_KEY` |
| `GET /api/youtube/resolve?q=&region=` | Any song by name → best embeddable video + ranked alternates (cached, quota-guarded, 10 new searches/min per client) | `YOUTUBE_API_KEY` |
| `GET /api/youtube/official?title=` | Official video Wikidata records for a title, checked through oEmbed | none |
| `GET /api/audius/search?q=&limit=` | Streamable, ungated Audius tracks | none |
| `GET /api/youtube/oembed?id=` | Details for a pasted YouTube link (public oEmbed) | none |
| `GET /api/jamendo/search?q=&limit=` | CC tracks with licence information; only tracks with a licence and an https stream | `JAMENDO_CLIENT_ID` |
| `GET /api/discover/search?q=&country=&limit=` | Apple catalogue songs, artists and albums (metadata only; `playbackType: 'none'`) | none |
| `GET /api/discover/shelf?id=` | An editorial shelf (topic chosen by SK in `discover/shelves.js`, filled from Apple) | none |
| `GET /api/discover/album?id=` / `artist?id=` | An Apple album with its songs; an artist with own albums, singles, songs and Wikipedia info | none |
| `GET /api/discover/artist-info?name=` | Wikipedia summary and a freely licensed Commons photo with its credit | none |
| `GET /api/health/providers` | One real request per provider: status and latency only, at most every 5 minutes | — |

Security controls in the functions:
- GET only.
- Inputs are validated: query 1–120 characters with control characters removed, and an 11-character YouTube ID.
- Best-effort rate limit of 60 requests per minute per IP.
- 8-second upstream timeout.
- Keys are never echoed. URLs that contain keys are never logged or returned in errors.
- In-memory and CDN caching protects provider quota.

## Environment variables

All are **server-side only**. Never prefix them with `VITE_`. See the README's "How to get free API keys".

| Name | Where to get it | Used by |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Google Cloud Console → enable **YouTube Data API v3** → Credentials → API key. Restrict it to that API. | `/api/youtube/search` |
| `JAMENDO_CLIENT_ID` | https://devportal.jamendo.com → create an app | `/api/jamendo/search` |
| `YOUTUBE_DAILY_QUOTA` (optional) | Your project's daily quota if Google raised it (default 10000) | quota guard |
| `MONGODB_URI` (optional) | MongoDB Atlas free tier | shared resolve cache and quota counter (also accounts) |

- **Locally:** create `.env.local` in the repository root (git-ignored). Use the names from `.env.example`.
- **On Vercel:** Project → Settings → Environment Variables. Add both for Production and Preview, then redeploy.

## Discovery and previews: Apple and Wikipedia (no key needed)

- **Apple (iTunes Search and Lookup API)** gives metadata, official cover art (`*.mzstatic.com`) and a 30-second preview of most songs (`audio-ssl.itunes.apple.com`). Storefronts: India, Pakistan, UAE, UK, US (Settings › Audio › Discovery).
  - Songs from Apple are metadata. When one is played, the resolver looks for an authorised full-length source exactly as for catalogue songs (curated upload, then YouTube or Jamendo search with keys). If there is none, it plays **Apple's preview of that same recording**, as a separate source with `isPreview: true`, labelled *Preview · 30 s*, with a link to Apple Music. Never another recording.
  - Catalogue songs were matched to Apple once, offline (`scripts/enrich-catalogue.mjs`), with a strict matcher: same title (credits like "From …" allowed; remix, unplugged, duet, female version and similar rejected), at least one credited artist, and a year and film check. 157 of 182 matched; a spot check of 12 random matches found all 12 correct.
  - Rate limit about 20 requests a minute per IP; answers are cached 12 hours on the server and at the CDN.
- **Wikipedia / Wikimedia Commons** gives artist summaries (CC BY-SA 4.0, credited with a link) and photos only under free licences (`pilicense=free`, licence re-checked through `imageinfo`), always shown with author, licence and a link to the file. Requests use a generic User-Agent and carry no user data.
- **Not used:** Deezer, MusicBrainz, Audius and LRCLIB (lyrics) could not be reached from the development network (connections blocked), so they were not integrated or tested. None is needed for the current features; LRCLIB would be the candidate for lyrics after a licensing review.
- **Order of sources when a song is played:** curated official upload → YouTube search (key) → Jamendo (key) → Apple preview → *Playback unavailable*. With *Prefer audio that keeps playing with the screen off*, the Apple preview comes first.

## Licensing limits

- **YouTube.**
  - Playback is allowed only through the embedded player, under the YouTube Terms of Service and the YouTube API Services Terms and Developer Policies. Ads, branding and controls must stay.
  - The player must be visible and at least 200×200 px. SK's floating player is 360×203 on desktop and full-width × 200 on mobile. Closing it stops playback.
  - Video owners can block embedding. These videos show *Playback unavailable* (errors 101, 150 and 153).
  - Data API quota: 10,000 units a day by default. Each song lookup costs about 101 units, so roughly 95 new lookups a day before caching. Request a quota extension for production.
  - Data API data must be refreshed or deleted within 30 days. SK's resolution cache keeps decisions for 7 days at most.
  - A Google API compliance audit applies before large-scale use.
- **Jamendo.**
  - The free API is for **non-commercial use only**. Commercial use needs a Jamendo Licensing agreement.
  - Every track carries its Creative Commons licence. SK shows the attribution, the licence and a link back.
  - Jamendo hosts independent artists, so Bollywood and major-label songs will not match there. Those resolve only to official YouTube uploads.
- **Apple.** Previews and artwork come from Apple's public Search API, whose terms allow them for promoting the content with a link to the store. SK shows the link on every preview. Previews may not be downloaded or saved, and SK does neither. A commercial launch should confirm the use with Apple.
- **Wikipedia and Commons.** Text under CC BY-SA 4.0 and photos under their own free licences, always credited.
- **SK catalogue.** The catalogue remains metadata only. SK holds no recording rights, and `rights.download` is always false.

## Content Security Policy (`vercel.json`)

`script-src` allows `https://www.youtube.com` and `https://s.ytimg.com`, which serve the IFrame API. `frame-src` allows `https://www.youtube-nocookie.com` and `https://www.youtube.com`. `img-src` allows `https://i.ytimg.com`, `https://*.jamendo.com`, `https://*.mzstatic.com` (Apple covers), `https://upload.wikimedia.org` and `https://thumb.wikimedia.org` (artist photos). `media-src` allows `https://*.jamendo.com` and `https://audio-ssl.itunes.apple.com` (previews). `connect-src` stays `'self'`. An end-to-end test plays a live YouTube video under this exact policy.

## Unified track schema

Every provider result is normalised into one contract (`packages/api-contracts/src/track.js`, validated by `validateTrack`):

| Master-prompt field | Field in the contract | Notes |
| --- | --- | --- |
| id | `id` | `catalogue-slug`, `youtube:<videoId>` or `jamendo:<id>` |
| title, artist, album, artwork | `title`, `artist` (+ `artistIds`), `album`, `artwork` | `artwork` is an https URL from the provider, or null (SK generates art) |
| duration | `duration` (alias `durationSec`) | Seconds |
| language, genre, releaseYear | `language`, `genres`, `year` | Catalogue tracks carry them; provider tracks only when the provider reports them |
| provider, providerTrackId | `provider`, `providerTrackId` | |
| playbackType | `playbackType` | `youtube_embed`, `direct_audio` or `none` |
| playbackAvailability | `playbackAvailability` | `available`, `requires_resolution`, `unavailable`, `not_embeddable`, `region_blocked` |
| streamingRights, downloadRights | `rights.streaming`, `rights.download` | `download` is always false |
| attribution | `rights.attribution`, `rights.license`, `rights.licenseUrl`, `rights.sourceUrl`, `rights.commercialUse` | Shown with licensed audio |
| regionAvailability | `playbackAvailability: 'region_blocked'` | No per-country list is stored |
| — | `streamUrl` | Only for `direct_audio`; never set for YouTube |

The validator rejects a track that claims to stream without a streaming right, and any YouTube track that carries a media URL.

## Catalogue automation

`npm run seed:catalogue -- --dry-run` plans, and `npm run seed:catalogue -- --terms "Arijit Singh,bollywood 2015"` runs, `scripts/build-catalogue-seed.mjs`: Apple metadata (3.2 s between calls), then one YouTube search per new song through the strict matcher, at most `--max-searches` (default 90) per run, saved after every batch and resumable. It writes metadata and video ids to `data/catalogue-seed.json` and never stores audio or preview clips.

- **New-release sync** (`apps/api/src/jobs/syncReleases.js`): once a day (Vercel Cron, `30 3 * * *` UTC) or on demand from Admin → Providers & sync. It searches YouTube for recent music uploads in India, keeps only uploads from official channels (Topic, VEVO or known labels), and stores them as `pending`. Each run costs about 101 Data API units. Runs are recorded and shown in the admin console.
- **Review:** admins approve or reject pending tracks in Admin → Catalogue review. Only approved tracks are featured.
- **Snapshots:** when a signed-in listener likes, plays or adds a provider track, the server re-validates the track's metadata and stores it, so the library can show it on any device. Audio is never stored.

## Personal uploads (Provider C): not built

Uploading your own recordings is **blocked** on infrastructure that does not exist yet: private object storage with signed URLs, file validation and malware scanning, per-user quotas, and a copyright complaint and takedown process. The feature flag is locked in the admin console.
