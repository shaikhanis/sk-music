/**
 * Internet Archive provider: full-length music that netlabels publish on archive.org under
 * Creative Commons licences.
 *
 * Only the curated `netlabels` collection is used. Open-upload collections also hold film and
 * label recordings that uploaders have wrongly marked "public domain" or "CC", so a licence
 * claimed there is not proof of permission. Netlabel releases are published by the labels
 * themselves, with the licence they chose.
 *
 * Every track keeps its licence, a link to the release, and an attribution line. Licences
 * are mostly non-commercial (NC), so `commercialUse` is always false.
 */
export const ARCHIVE_PROVIDER_ID = 'archive';
export const ARCHIVE_COLLECTION = 'netlabels';

/** archive.org identifiers: letters, digits, dot, dash and underscore. */
export const ARCHIVE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

const https = (url) => (typeof url === 'string' ? url.replace(/^http:\/\//i, 'https://') : null);

/**
 * Licence URL → display name, or null when it is not a Creative Commons licence or dedication.
 * "http://creativecommons.org/licenses/by-nc-nd/3.0/us/" → "CC BY-NC-ND 3.0".
 */
export function archiveLicense(url) {
  const u = https(url);
  if (!u || !/^https:\/\/creativecommons\.org\//i.test(u)) return null;
  if (/\/publicdomain\/zero\/(\d\.\d)/i.test(u)) return { name: `CC0 ${/\/zero\/(\d\.\d)/i.exec(u)[1]}`, url: u };
  if (/\/publicdomain\/mark\//i.test(u)) return { name: 'Public Domain Mark', url: u };
  if (/\/licenses\/publicdomain\/?$/i.test(u)) return { name: 'Public Domain Dedication', url: u };
  const m = /\/licenses\/([a-z-]+)\/(\d\.\d)/i.exec(u);
  if (!m) return null;
  // Some old releases write "by-nd-nc"; the licence is the same as BY-NC-ND.
  const parts = m[1].toLowerCase().split('-');
  const order = ['by', 'nc', 'nd', 'sa'];
  if (!parts.every((p) => order.includes(p)) || parts[0] !== 'by') return null;
  const name = parts.sort((a, b) => order.indexOf(a) - order.indexOf(b)).join('-').toUpperCase();
  return { name: `CC ${name} ${m[2]}`, url: u };
}

/** "146.63" or "02:26" or "1:02:26" → whole seconds (0 when unknown). */
export function parseArchiveLength(value) {
  if (value === undefined || value === null) return 0;
  const s = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
  return 0;
}

const first = (v) => (Array.isArray(v) ? v[0] : v);
const text = (v, max = 200) => {
  const s = first(v);
  return typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim().slice(0, max) : null;
};
const yearOf = (v) => {
  const m = /(\d{4})/.exec(String(first(v) ?? ''));
  return m ? Number(m[1]) : null;
};

export const archiveArtwork = (identifier) => `https://archive.org/services/img/${identifier}`;
export const archiveItemUrl = (identifier) => `https://archive.org/details/${identifier}`;
const fileUrl = (identifier, name) => `https://archive.org/download/${identifier}/${name.split('/').map(encodeURIComponent).join('/')}`;

/** A search result (one release), or null when it lacks an id or a usable licence. */
export function normalizeArchiveItem(doc) {
  const id = text(doc?.identifier, 100);
  if (!id || !ARCHIVE_ID.test(id)) return null;
  const license = archiveLicense(text(doc.licenseurl, 300));
  if (!license) return null;
  return {
    id,
    title: text(doc.title) ?? id,
    artist: text(doc.creator) ?? 'Various artists',
    year: yearOf(doc.year ?? doc.date),
    license: license.name,
    licenseUrl: license.url,
    artwork: archiveArtwork(id),
    sourceUrl: archiveItemUrl(id),
    provider: ARCHIVE_PROVIDER_ID,
  };
}

const AUDIO_FORMAT = /mp3/i;
const SKIP_NAME = /(^|\/)(_|\.)|sample|preview|_spectrogram/i;

/**
 * Release metadata (`/metadata/<id>`) → its playable tracks, in release order.
 * Only MP3 files are used (every browser plays them); one file per recording.
 */
export function normalizeArchiveTracks(metadata) {
  const meta = metadata?.metadata;
  const id = text(meta?.identifier, 100);
  if (!id || !ARCHIVE_ID.test(id) || !Array.isArray(metadata.files)) return { item: null, tracks: [] };
  const license = archiveLicense(text(meta.licenseurl, 300));
  const collections = [].concat(meta.collection ?? []);
  const item = {
    id,
    title: text(meta.title) ?? id,
    artist: text(meta.creator) ?? 'Various artists',
    year: yearOf(meta.year ?? meta.date),
    license: license?.name ?? null,
    licenseUrl: license?.url ?? null,
    artwork: archiveArtwork(id),
    sourceUrl: archiveItemUrl(id),
    provider: ARCHIVE_PROVIDER_ID,
  };
  // Outside the netlabels collection, or without a CC licence, nothing is playable.
  if (!license || !collections.includes(ARCHIVE_COLLECTION)) return { item, tracks: [] };

  // One file per recording: derived copies name their source in `original`. Keep the best
  // MP3 of each: the uploaded original, then a VBR copy, then any other bitrate.
  const rank = (f) => (f.source === 'original' ? 0 : /vbr/i.test(f.format ?? '') ? 1 : 2);
  const best = new Map();
  for (const f of metadata.files) {
    if (typeof f?.name !== 'string' || !AUDIO_FORMAT.test(f.format ?? '') || SKIP_NAME.test(f.name)) continue;
    const key = (f.source === 'original' ? f.name : f.original ?? f.name).toLowerCase();
    const prev = best.get(key);
    if (!prev || rank(f) < rank(prev)) best.set(key, f);
  }
  // Release order: file names carry the track number ("…_cd1_03_-_title.mp3"); archive.org's
  // `track` field is often missing or wrong.
  const files = [...best.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([, f]) => f);
  const tracks = [];
  for (const f of files) {
    // Without a title, name it after the uploaded recording, not a derived copy ("…_vbr.mp3").
    const fileName = f.source === 'original' ? f.name : (f.original ?? f.name);
    const title = text(f.title) ?? fileName.replace(/^.*\//, '').replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ');
    const artist = text(f.creator ?? f.artist) ?? item.artist;
    const duration = parseArchiveLength(f.length);
    tracks.push({
      id: `${ARCHIVE_PROVIDER_ID}:${id}/${f.name}`,
      title,
      artist,
      artistIds: [],
      album: item.title,
      artwork: item.artwork,
      duration,
      durationSec: duration,
      year: item.year,
      genres: [],
      moods: [],
      provider: ARCHIVE_PROVIDER_ID,
      providerTrackId: `${id}/${f.name}`,
      playbackType: 'direct_audio',
      playbackAvailability: 'available',
      streamUrl: fileUrl(id, f.name),
      rights: {
        streaming: true,
        download: false,
        commercialUse: false,
        license: license.name,
        licenseUrl: license.url,
        attribution: `“${title}” by ${artist}, licensed under ${license.name}, via the Internet Archive`,
        sourceUrl: item.sourceUrl,
      },
      sourceMeta: { channelTitle: artist, licensedContent: true, itemId: id },
    });
  }
  return { item, tracks: tracks.slice(0, 60) };
}

/**
 * Builds an archive.org search for the listener’s words (all of them, or any of them with
 * `any`). Lucene syntax is stripped, so a query
 * can only ever be plain words matched in the title, creator or subject of netlabel releases.
 */
export function archiveQuery(words, { any = false } = {}) {
  const clean = String(words ?? '')
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\b(AND|OR|NOT|TO)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (!clean) return null;
  const terms = any ? clean.split(' ').join(' OR ') : clean.split(' ').join(' AND ');
  return `(title:(${terms}) OR creator:(${terms}) OR subject:(${terms})) AND collection:${ARCHIVE_COLLECTION} AND mediatype:audio AND licenseurl:*creativecommons.org*`;
}

/** Curated shelves of free, full-length netlabel music. `subjects` are plain words (see archiveQuery). */
export const ARCHIVE_SHELVES = {
  'free-lofi': { title: 'Lo-fi and chill', subtitle: 'Slow beats for study and late nights', words: 'lofi chillout downtempo' },
  'free-piano': { title: 'Piano and calm', subtitle: 'Quiet piano and modern classical', words: 'piano neoclassical' },
  'free-jazz': { title: 'Jazz', subtitle: 'Nu-jazz and jazzy beats from netlabels', words: 'jazz' },
  'free-ambient': { title: 'Ambient and focus', subtitle: 'Long, calm pieces for focus', words: 'ambient drone' },
  'free-hiphop': { title: 'Instrumental hip-hop', subtitle: 'Beats and boom-bap', words: 'hiphop instrumental beats' },
  'free-world': { title: 'World fusion', subtitle: 'Sitar, oud, tabla and global fusion', words: 'world ethnic sitar oud tabla' },
  'free-electronic': { title: 'Electronic', subtitle: 'House, techno and electronica', words: 'electronic house techno' },
};

export const ARCHIVE_PROVIDER = {
  id: ARCHIVE_PROVIDER_ID,
  name: 'Internet Archive (netlabel music, Creative Commons)',
  status: 'active',
  phase: 3,
  capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct_audio', download: false, lyrics: false },
  requirements: ['No key and no fee', 'Only the curated netlabels collection; most licences are non-commercial (NC)'],
  compliance:
    'Full-length releases that netlabels publish under Creative Commons. Each song shows its licence, artist and a link to the release. Open-upload collections are not used, because their licence labels are not reliable.',
};
