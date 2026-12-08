import { normalize } from '@sk/shared';

/**
 * Apple catalogue (iTunes Search and Lookup API) — discovery metadata, official cover art and
 * Apple's 30-second previews.
 *
 * Rights, stated in the data rather than in UI copy:
 * - A song found here is METADATA ONLY (`playbackType: 'none'`). It never claims streaming rights.
 * - Apple publishes a 30-second preview clip for most songs. `previewSource()` turns that clip into
 *   a separate, clearly marked `direct_audio` source (`isPreview: true`). The player uses it only
 *   when no full-length authorised source exists, and always says it is a 30-second preview.
 * - Content is shown to promote the music, with a link back to Apple Music, as Apple's terms ask.
 */
export const ITUNES_PROVIDER = {
  id: 'itunes',
  name: 'Apple catalogue (metadata, artwork, 30 s previews)',
  status: 'active',
  phase: 3,
  capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct_audio', download: false, lyrics: false },
  requirements: ['No key. About 20 requests a minute per IP: responses are cached', 'Show content only to promote it, linking to Apple Music'],
  compliance:
    'Song, album and artist metadata with official cover art. Only Apple’s own 30-second previews play, labelled as previews, through HTML audio. Full songs are never claimed; a full-length version comes from an authorised provider or not at all.',
};

export const ITUNES_COUNTRIES = ['IN', 'PK', 'US', 'GB', 'AE'];
const ARTWORK_HOST = /^https:\/\/is\d+-ssl\.mzstatic\.com\//;
const PREVIEW_HOST = /^https:\/\/audio-ssl\.itunes\.apple\.com\//;
const APPLE_LINK = /^https:\/\/(music|itunes)\.apple\.com\//;

/** Apple serves any square size from the same path: 100x100bb.jpg → 600x600bb.jpg. */
export function itunesArtwork(url, size = 600) {
  if (typeof url !== 'string' || !ARTWORK_HOST.test(url)) return null;
  return url.replace(/\/\d+x\d+(bb|cc|sr)?\.(jpg|png|webp)$/i, `/${size}x${size}bb.jpg`);
}

const appleLink = (url) => (typeof url === 'string' && APPLE_LINK.test(url) ? url.replace(/[?&]uo=\d+/, '') : null);

// Apple's primary genres that also tell the language.
const GENRE_LANGUAGE = {
  bollywood: 'hindi',
  'indian pop': 'hindi',
  hindi: 'hindi',
  punjabi: 'punjabi',
  'punjabi pop': 'punjabi',
  marathi: 'marathi',
  tamil: 'tamil',
  telugu: 'telugu',
  malayalam: 'malayalam',
  kannada: 'kannada',
  bengali: 'bengali',
  gujarati: 'gujarati',
};
const GENRE_MAP = {
  bollywood: 'bollywood',
  'indian pop': 'pop',
  pop: 'pop',
  'k-pop': 'pop',
  rock: 'rock',
  'hard rock': 'rock',
  alternative: 'rock',
  'hip-hop/rap': 'hip-hop',
  'hip hop': 'hip-hop',
  rap: 'hip-hop',
  'hardcore rap': 'hip-hop',
  dance: 'edm',
  electronic: 'edm',
  house: 'edm',
  jazz: 'jazz',
  classical: 'classical',
  'indian classical': 'classical',
  carnatic: 'classical',
  hindustani: 'classical',
  ghazals: 'ghazal',
  ghazal: 'ghazal',
  sufi: 'sufi',
  qawwali: 'sufi',
  devotional: 'folk',
  'indian folk': 'folk',
  folk: 'folk',
  'singer/songwriter': 'indie',
  'indie pop': 'indie',
  soundtrack: 'instrumental',
};

/** "Tere Liye (From \"Prince\")" → "tere liye"; keeps letters of every script. */
export function songTitleKey(title = '') {
  return normalize(String(title).replace(/\s*[([].*?[)\]]/g, ' ').replace(/\s+-\s+.*$/, ''))
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const compact = (s = '') => normalize(s).replace(/[^\p{L}\p{N}]/gu, '');

/** "Rockstar (Original Motion Picture Soundtrack)" → "Rockstar"; null when the album is not a film soundtrack. */
export function soundtrackTitle(collectionName = '') {
  const m = String(collectionName).match(/^(.*?)\s*[([](?:original\s+)?(?:motion\s+picture\s+)?(?:soundtrack|ost|music from the motion picture)[^)\]]*[)\]]/i);
  return m ? m[1].trim() : null;
}

const yearOf = (date) => {
  const y = Number.parseInt(String(date ?? '').slice(0, 4), 10);
  return Number.isInteger(y) && y > 1800 ? y : null;
};

/** An Apple song result → SK track (metadata only; see `previewSource` for the clip). */
export function normalizeItunesSong(r, { country = 'IN' } = {}) {
  if (!r || r.kind !== 'song' || !r.trackId || !r.trackName || !r.artistName) return null;
  const genreKey = normalize(r.primaryGenreName ?? '');
  const genre = GENRE_MAP[genreKey] ?? null;
  const preview = typeof r.previewUrl === 'string' && PREVIEW_HOST.test(r.previewUrl) ? r.previewUrl : null;
  const duration = Number.isFinite(r.trackTimeMillis) ? Math.round(r.trackTimeMillis / 1000) : 0;
  const sourceUrl = appleLink(r.trackViewUrl);
  return {
    id: `itunes:${r.trackId}`,
    provider: 'itunes',
    providerTrackId: String(r.trackId),
    title: String(r.trackName).slice(0, 200),
    artist: String(r.artistName).slice(0, 200),
    artistIds: [],
    album: r.collectionName ? String(r.collectionName).slice(0, 200) : null,
    artwork: itunesArtwork(r.artworkUrl100),
    duration,
    durationSec: duration,
    year: yearOf(r.releaseDate),
    releaseDate: typeof r.releaseDate === 'string' ? r.releaseDate.slice(0, 10) : null,
    genres: genre ? [genre] : [],
    moods: [],
    language: GENRE_LANGUAGE[genreKey] ?? null,
    movieTitle: soundtrackTitle(r.collectionName),
    explicit: r.trackExplicitness === 'explicit',
    refs: {
      artistId: r.artistId ? String(r.artistId) : null,
      collectionId: r.collectionId ? String(r.collectionId) : null,
      country: String(country).toUpperCase(),
    },
    playbackType: 'none',
    playbackAvailability: 'requires_resolution',
    streamUrl: null,
    preview: preview ? { url: preview, sourceUrl } : null,
    rights: {
      streaming: false,
      download: false,
      commercialUse: false,
      license: 'Metadata and artwork from Apple (iTunes Search API)',
      licenseUrl: null,
      attribution: 'Metadata and artwork: Apple',
      sourceUrl,
    },
  };
}

/**
 * The 30-second preview of a song as its own direct-audio source. It is the same recording,
 * shortened by Apple, and is always labelled as a preview.
 */
export function previewSource(track) {
  const url = track?.preview?.url;
  if (!url || !PREVIEW_HOST.test(url)) return null;
  return {
    id: `itunes-preview:${track.providerTrackId ?? track.id}`,
    provider: 'itunes',
    providerTrackId: String(track.providerTrackId ?? track.id),
    title: track.title,
    artist: track.artist,
    artistIds: track.artistIds ?? [],
    album: track.album ?? null,
    artwork: track.artwork ?? null,
    duration: 30,
    durationSec: 30,
    year: track.year ?? null,
    genres: track.genres ?? [],
    moods: track.moods ?? [],
    isPreview: true,
    previewOf: track.id,
    playbackType: 'direct_audio',
    playbackAvailability: 'available',
    streamUrl: url,
    rights: {
      streaming: true,
      download: false,
      commercialUse: false,
      license: 'Apple Music 30-second preview',
      licenseUrl: 'https://www.apple.com/legal/internet-services/itunes/',
      attribution: 'Preview courtesy of Apple Music',
      sourceUrl: track.preview.sourceUrl ?? track.rights?.sourceUrl ?? null,
    },
  };
}

export function normalizeItunesAlbum(r) {
  if (!r || r.wrapperType !== 'collection' || !r.collectionId || !r.collectionName) return null;
  return {
    id: String(r.collectionId),
    title: String(r.collectionName).slice(0, 200),
    artist: String(r.artistName ?? '').slice(0, 200),
    artistId: r.artistId ? String(r.artistId) : null,
    artwork: itunesArtwork(r.artworkUrl100),
    year: yearOf(r.releaseDate),
    releaseDate: typeof r.releaseDate === 'string' ? r.releaseDate.slice(0, 10) : null,
    trackCount: Number.isInteger(r.trackCount) ? r.trackCount : null,
    genre: r.primaryGenreName ?? null,
    movieTitle: soundtrackTitle(r.collectionName),
    isSingle: /\s-\s(single|ep)$/i.test(r.collectionName),
    sourceUrl: appleLink(r.collectionViewUrl),
  };
}

export function normalizeItunesArtist(r) {
  if (!r || r.wrapperType !== 'artist' || !r.artistId || !r.artistName) return null;
  return {
    id: String(r.artistId),
    name: String(r.artistName).slice(0, 200),
    genre: r.primaryGenreName ?? null,
    sourceUrl: appleLink(r.artistLinkUrl),
  };
}

const VARIANT = /\b(remix|reprise|unplugged|cover|lofi|lo-fi|slowed|reverb|karaoke|instrumental|mashup|sped up|8d|acoustic|live|version|edit)\b/i;

/**
 * How confident we are that an Apple song is the SAME recording as an SK catalogue song.
 * 0 = reject. Strict on purpose: a missing match is better than a wrong cover or preview.
 *
 * @param {{title: string, artistNames: string[], year?: number|null, movieTitle?: string|null}} song
 * @param {object} result raw iTunes song result
 */
export function itunesMatchScore(song, result) {
  if (!result?.trackName || !result?.artistName) return 0;
  const want = songTitleKey(song.title);
  const got = songTitleKey(result.trackName);
  if (!want || !got) return 0;
  const exact = want === got;
  const close = !exact && (got.startsWith(`${want} `) || want.startsWith(`${got} `)) && Math.abs(got.length - want.length) <= 8;
  if (!exact && !close) return 0;
  if (VARIANT.test(result.trackName) && !VARIANT.test(song.title)) return 0;
  // "(Duet)", "(Male)", "(Sad Version)", "(Part 2)" mark a different recording unless SK's title says
  // the same. Credits like "(From "Film")" or "(feat. X)" do not.
  const qualifiers = (t) => [...String(t).matchAll(/[([]([^)\]]+)[)\]]/g)].map((m) => normalize(m[1]));
  const ours = qualifiers(song.title).join(' ');
  const benign = /^(from|feat|ft|with|original|theme|title track|soundtrack|ost|music from|coke studio|remastered|\d{4} remaster)/;
  if (qualifiers(result.trackName).some((q) => !benign.test(q) && !ours.includes(q))) return 0;

  const artistsGot = compact(result.artistName);
  const artistHits = (song.artistNames ?? []).filter((n) => n && artistsGot.includes(compact(n))).length;
  if (!artistHits) return 0;

  let score = exact ? 60 : 40;
  score += Math.min(artistHits, 3) * 10;
  const year = yearOf(result.releaseDate);
  if (song.year && year) {
    const gap = Math.abs(year - song.year);
    if (gap <= 1) score += 15;
    else if (gap > 15) score -= 10; // compilations and remasters re-date old songs
  }
  if (song.movieTitle && result.collectionName && compact(result.collectionName).includes(compact(song.movieTitle))) score += 20;
  return Math.max(score, 1);
}

/** Best Apple match for an SK song, or null. */
export function bestItunesMatch(song, results = []) {
  let best = null;
  let bestScore = 0;
  for (const r of results) {
    if (r?.kind !== 'song') continue;
    const s = itunesMatchScore(song, r);
    if (s > bestScore) {
      best = r;
      bestScore = s;
    }
  }
  return bestScore >= 70 ? best : null;
}

/** Merges results from several storefronts, dropping the same recording seen twice. */
export function dedupeSongs(tracks = []) {
  const seen = new Set();
  const out = [];
  for (const t of tracks) {
    if (!t) continue;
    const key = `${songTitleKey(t.title)}|${compact(t.artist).slice(0, 24)}`;
    if (seen.has(t.id) || seen.has(key)) continue;
    seen.add(t.id);
    seen.add(key);
    out.push(t);
  }
  return out;
}

/**
 * Apple's public iTunes Store chart feed (`/<country>/rss/topsongs/limit=N/json`) → song ids
 * in chart order. Only ids are taken from the feed; the songs are then looked up, so they go
 * through the same normalisation (and the same preview rules) as every other Apple song.
 */
export function chartIdsFromFeed(json, { limit = 50 } = {}) {
  const entries = [].concat(json?.feed?.entry ?? []);
  const ids = [];
  for (const e of entries) {
    const id = e?.id?.attributes?.['im:id'];
    if (typeof id === 'string' && /^\d{1,12}$/.test(id) && !ids.includes(id)) ids.push(id);
    if (ids.length >= limit) break;
  }
  return ids;
}
