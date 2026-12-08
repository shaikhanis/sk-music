import { ARCHIVE_ID, ARCHIVE_SHELVES, archiveQuery, normalizeArchiveItem, normalizeArchiveTracks } from '@sk/music-engine/providers/archive';
import { createCache, fetchJson, UpstreamError } from './http.js';

/**
 * Server-side client for the Internet Archive (archive.org). No key and no fee. The Archive
 * asks API users to identify themselves and keep request rates modest, so answers are cached
 * here and at the CDN, and a generic client name is sent (no personal details).
 */
const HEADERS = { 'User-Agent': 'SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)' };
const cache = createCache({ ttlMs: 12 * 3600_000, max: 300 });
const FIELDS = ['identifier', 'title', 'creator', 'licenseurl', 'year', 'date'];

function check(status, body, what) {
  if (status === 429 || status === 503) throw new UpstreamError('rate_limited', 503, 'The Internet Archive is busy. Try again in a minute.');
  if (status !== 200 || !body) throw new UpstreamError('upstream_error', 502, `The Internet Archive did not answer${what ? ` (${what})` : ''}.`);
  return body;
}

/** Releases matching a query, most downloaded first. */
export async function archiveSearch({ words, any = false, rows = 24, page = 1 }, { fetchImpl } = {}) {
  const q = archiveQuery(words, { any });
  if (!q) throw new UpstreamError('invalid_query', 400, 'Provide a search text of 1–100 characters.');
  const key = `s|${any}|${rows}|${page}|${q}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const url = new URL('https://archive.org/advancedsearch.php');
  for (const f of FIELDS) url.searchParams.append('fl[]', f);
  url.searchParams.append('sort[]', 'downloads desc');
  url.searchParams.set('q', q);
  url.searchParams.set('rows', String(rows));
  url.searchParams.set('page', String(page));
  url.searchParams.set('output', 'json');
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 10_000, headers: HEADERS });
  const response = check(status, body, 'search').response;
  if (!response || !Array.isArray(response.docs)) throw new UpstreamError('upstream_error', 502, 'The Internet Archive did not answer.');
  const value = { items: response.docs.map(normalizeArchiveItem).filter(Boolean), total: Number(response.numFound) || 0, page };
  cache.set(key, value);
  return value;
}

/** One curated shelf of free netlabel releases. */
export async function archiveShelf(id, opts) {
  const def = Object.hasOwn(ARCHIVE_SHELVES, id) ? ARCHIVE_SHELVES[id] : null;
  if (!def) throw new UpstreamError('not_found', 404, 'Unknown shelf.');
  const res = await archiveSearch({ words: def.words, any: true, rows: 18 }, opts);
  return { id, title: def.title, subtitle: def.subtitle, source: 'archive', items: res.items };
}

/** A release and its playable tracks. */
export async function archiveItem(id, { fetchImpl } = {}) {
  if (!ARCHIVE_ID.test(id ?? '')) throw new UpstreamError('invalid_id', 400, 'Invalid release id.');
  const key = `i|${id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { status, body } = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(id)}`, { fetchImpl, timeoutMs: 10_000, headers: HEADERS });
  const data = check(status, body, 'release');
  // archive.org answers 200 with {} for an unknown id.
  if (!data.metadata) throw new UpstreamError('not_found', 404, 'Release not found.');
  const value = normalizeArchiveTracks(data);
  cache.set(key, value);
  return value;
}
