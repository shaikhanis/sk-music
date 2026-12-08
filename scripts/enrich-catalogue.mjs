#!/usr/bin/env node
/**
 * Catalogue enrichment: real artwork, previews and artist photos for the SK catalogue.
 *
 *   node scripts/enrich-catalogue.mjs            # rebuilds packages/music-engine/src/catalogue/media.js
 *
 * - Songs: matched to Apple's catalogue (iTunes Search API) with the strict matcher in
 *   providers/itunes.js. A song with no confident match keeps SK's generated cover; it is never
 *   given another recording's art or preview.
 * - Films: the cover of the matched official soundtrack album.
 * - People: Wikipedia article, free-licence photo only, with author and licence for the credit.
 *
 * Apple allows about 20 calls a minute, so the script waits 3.2 s between Apple calls (~10 min).
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMusicEngine } from '@sk/music-engine';
import { bestItunesMatch, itunesArtwork, normalizeItunesAlbum, songTitleKey } from '@sk/music-engine/providers/itunes';
import { itunesSearchRaw } from '../api/_lib/itunes.js';
import { fetchArtistInfo } from '../api/_lib/wikipedia.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_MEDIA = path.join(root, 'packages/music-engine/src/catalogue/media.js');
const OUT_BIOS = path.join(root, 'packages/music-engine/src/catalogue/artistBios.js');
const APPLE_GAP_MS = 3200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const compact = (s = '') => songTitleKey(s).replace(/ /g, '');

const { catalogue } = createMusicEngine();
const tracks = catalogue.allTracks();
const movies = catalogue.allMovies();

let lastApple = 0;
async function apple(params) {
  const wait = lastApple + APPLE_GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastApple = Date.now();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await itunesSearchRaw(params);
    } catch (err) {
      if (attempt === 2) throw err;
      await sleep(20_000); // rate limited: back off
    }
  }
  return [];
}

// ---- People (Wikipedia), in parallel with Apple ---------------------------------------------
async function enrichPeople() {
  const people = catalogue.allArtists().concat(
    [...new Set(tracks.flatMap((t) => [...t.composerIds, ...t.lyricistIds]))].map((id) => catalogue.getArtist(id)).filter(Boolean),
  );
  const unique = [...new Map(people.map((p) => [p.id, p])).values()];
  const media = {};
  const bios = {};
  let i = 0;
  async function worker() {
    while (i < unique.length) {
      const person = unique[i];
      i += 1;
      try {
        let info = null;
        for (let attempt = 0; attempt < 4; attempt += 1) {
          try {
            info = await fetchArtistInfo(person.name);
            break;
          } catch (err) {
            if (attempt === 3) throw err;
            await sleep(1500 * (attempt + 1)); // Wikipedia throttles bursts: back off and retry
          }
        }
        if (!info) continue;
        bios[person.id] = { title: info.title, description: info.description, extract: info.extract, pageUrl: info.pageUrl, image: info.image };
        if (info.image) media[person.id] = info.image.url;
      } catch (err) {
        console.warn(`  wikipedia: ${person.name}: ${err.message}`);
      }
    }
  }
  await Promise.all([worker(), worker()]);
  console.log(`People: ${Object.keys(bios).length}/${unique.length} articles, ${Object.keys(media).length} free photos`);
  return { media, bios };
}

// ---- Songs and films (Apple) ----------------------------------------------------------------
async function enrichSongs() {
  const media = {};
  const albumsSeen = new Map(); // collectionId → { name, artwork }
  let n = 0;
  for (const t of tracks) {
    n += 1;
    const movie = t.movieId ? catalogue.getMovie(t.movieId) : null;
    const song = {
      title: t.title,
      artistNames: catalogue.names([...t.artistIds, ...t.composerIds]),
      year: t.year,
      movieTitle: movie?.title ?? null,
    };
    const first = catalogue.names(t.artistIds)[0] ?? '';
    const countries = t.region === 'global' || t.language === 'english' ? ['US', 'IN'] : ['IN', 'PK'];
    let match = null;
    for (const country of countries) {
      try {
        const results = await apple({ term: `${t.title.replace(/\(.*?\)/g, '')} ${first}`.trim(), entity: 'song', country, limit: 15 });
        match = bestItunesMatch(song, results);
        if (match) {
          match.country = country;
          break;
        }
      } catch (err) {
        console.warn(`  apple: ${t.id}: ${err.message}`);
      }
    }
    if (match) {
      const art = itunesArtwork(match.artworkUrl100);
      media[t.id] = {
        itunesId: String(match.trackId),
        collectionId: String(match.collectionId ?? ''),
        country: match.country,
        artwork: art,
        preview: typeof match.previewUrl === 'string' && match.previewUrl.startsWith('https://audio-ssl.itunes.apple.com/') ? match.previewUrl : null,
        album: match.collectionName ?? null,
      };
      if (match.collectionId) albumsSeen.set(String(match.collectionId), { name: match.collectionName, artwork: art });
    }
    if (n % 20 === 0) console.log(`  songs: ${n}/${tracks.length}, matched ${Object.keys(media).length}`);
  }
  console.log(`Songs: ${Object.keys(media).length}/${tracks.length} matched`);

  const movieArt = {};
  for (const m of movies) {
    const fromSongs = m.trackIds.map((id) => media[id]).find((x) => x?.album && compact(x.album).includes(compact(m.title)));
    if (fromSongs?.artwork) {
      movieArt[m.id] = fromSongs.artwork;
      continue;
    }
    try {
      const results = await apple({ term: m.title, entity: 'album', country: 'IN', limit: 15 });
      const album = results
        .map(normalizeItunesAlbum)
        .filter(Boolean)
        .find((a) => a.movieTitle && compact(a.movieTitle) === compact(m.title) && (!a.year || !m.year || Math.abs(a.year - m.year) <= 2));
      if (album?.artwork) movieArt[m.id] = album.artwork;
    } catch (err) {
      console.warn(`  apple album: ${m.id}: ${err.message}`);
    }
  }
  console.log(`Films: ${Object.keys(movieArt).length}/${movies.length} soundtrack covers`);
  return { media, movieArt };
}

// --people-only: refresh artist data and keep the existing song and film media.
const peopleOnly = process.argv.includes('--people-only');
async function existingSongs() {
  const m = await import('../packages/music-engine/src/catalogue/media.js');
  const { unpackArtwork, unpackPreview } = await import('../packages/music-engine/src/catalogue/mediaPack.js');
  const media = Object.fromEntries(
    Object.entries(m.TRACK_MEDIA).map(([id, [itunesId, collectionId, country, art, preview]]) => [id, { itunesId, collectionId, country, artwork: unpackArtwork(art), preview: unpackPreview(preview) }]),
  );
  const movieArt = Object.fromEntries(Object.entries(m.MOVIE_ART).map(([id, a]) => [id, unpackArtwork(a)]));
  return { media, movieArt };
}
const [people, songs] = await Promise.all([enrichPeople(), peopleOnly ? existingSongs() : enrichSongs()]);
const stamp = new Date().toISOString().slice(0, 10);
const header = (what) => `/**\n * ${what}\n * Generated by scripts/enrich-catalogue.mjs on ${stamp}. Do not edit by hand; run the script again.\n */\n`;

const ART = /^https:\/\/is(\d+)-ssl\.mzstatic\.com\/image\/thumb\/(.+)\/600x600bb\.jpg$/;
const PREVIEW = /^https:\/\/audio-ssl\.itunes\.apple\.com\/itunes-assets\/(.+)$/;
const packArt = (u) => (u && ART.test(u) ? u.replace(ART, '$1|$2') : null);
const packPreview = (u) => (u && PREVIEW.test(u) ? u.replace(PREVIEW, '$1') : null);
const rows = Object.fromEntries(
  Object.entries(songs.media).map(([id, m]) => [id, [m.itunesId, m.collectionId, m.country, packArt(m.artwork), packPreview(m.preview)]]),
);
const movieRows = Object.fromEntries(Object.entries(songs.movieArt).map(([id, u]) => [id, packArt(u)]).filter(([, v]) => v));

const mediaJs = `${header('Real artwork and previews for the SK catalogue (Apple), and artist photo URLs (Wikipedia, free licences only).')}
// Song row: [appleTrackId, appleCollectionId, storefront, packed artwork, packed preview path]
export const MEDIA_GENERATED_AT = '${stamp}';
export const TRACK_MEDIA = ${JSON.stringify(rows)};
export const MOVIE_ART = ${JSON.stringify(movieRows)};
export const ARTIST_PHOTOS = ${JSON.stringify(people.media)};
`;
const biosJs = `${header('Artist articles from Wikipedia (text CC BY-SA 4.0) and photo credits. Loaded only by artist pages.')}
export const ARTIST_BIOS = ${JSON.stringify(people.bios, null, 1)};
`;
await writeFile(OUT_MEDIA, mediaJs);
await writeFile(OUT_BIOS, biosJs);
console.log(`Wrote ${path.relative(root, OUT_MEDIA)} and ${path.relative(root, OUT_BIOS)}`);
