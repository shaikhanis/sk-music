import { normalizeItunesAlbum, normalizeItunesArtist, normalizeItunesSong } from '@sk/music-engine/providers/itunes';
import { createCache, fetchJson, UpstreamError } from './http.js';

/**
 * Server-side client for Apple's iTunes Search and Lookup API. No key is needed; Apple allows
 * roughly 20 calls a minute per IP, so every answer is cached here and at the CDN.
 */
const BASE = 'https://itunes.apple.com';
const cache = createCache({ ttlMs: 12 * 3600_000, max: 600 });
const ENTITIES = { song: 'song', album: 'album', artist: 'musicArtist' };

function check(status, body) {
  if (status === 403 || status === 429) throw new UpstreamError('rate_limited', 503, 'Apple’s catalogue is busy. Try again in a minute.');
  if (status !== 200 || !Array.isArray(body?.results)) throw new UpstreamError('upstream_error', 502, 'Apple’s catalogue did not answer.');
  return body.results;
}

function normalizeAll(results, country) {
  const songs = [];
  const albums = [];
  const artists = [];
  for (const r of results) {
    if (r?.kind === 'song') {
      const t = normalizeItunesSong(r, { country });
      if (t) songs.push(t);
    } else if (r?.wrapperType === 'collection') {
      const a = normalizeItunesAlbum(r);
      if (a) albums.push(a);
    } else if (r?.wrapperType === 'artist') {
      const a = normalizeItunesArtist(r);
      if (a) artists.push(a);
    }
  }
  return { songs, albums, artists };
}

/** Raw search (used by the catalogue enrichment script, which needs Apple's own fields). */
export async function itunesSearchRaw({ term, entity = 'song', country = 'IN', limit = 25, attribute = null }, { fetchImpl } = {}) {
  const url = new URL(`${BASE}/search`);
  const params = { term, media: 'music', entity: ENTITIES[entity] ?? 'song', country, limit: String(limit) };
  if (attribute === 'artistTerm') params.attribute = 'artistTerm';
  url.search = new URLSearchParams(params).toString();
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 9000 });
  return check(status, body);
}

/** Search songs, albums or artists in one storefront. */
export async function itunesSearch({ term, entity = 'song', country = 'IN', limit = 25, attribute = null }, { fetchImpl } = {}) {
  const key = `s|${entity}|${country}|${limit}|${attribute ?? ''}|${term.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const results = await itunesSearchRaw({ term, entity, country, limit, attribute }, { fetchImpl });
  const value = normalizeAll(results, country);
  cache.set(key, value);
  return value;
}

/**
 * Lookup by Apple id: an album with its songs (`entity=song`), or an artist with their albums
 * (`entity=album`) or songs (`entity=song`).
 */
export async function itunesLookup({ id, entity = 'song', country = 'IN', limit = 50, sort }, { fetchImpl } = {}) {
  const key = `l|${id}|${entity}|${country}|${limit}|${sort ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const url = new URL(`${BASE}/lookup`);
  const params = { id, entity, country, limit: String(limit) };
  if (sort) params.sort = sort;
  url.search = new URLSearchParams(params).toString();
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 9000 });
  const value = normalizeAll(check(status, body), country);
  cache.set(key, value);
  return value;
}
