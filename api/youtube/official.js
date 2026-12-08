import { normalizeYouTubeOEmbed } from '@sk/music-engine/providers/youtube';
import { WIKIDATA_API, wikidataSearchIds, wikidataVideoIds } from '@sk/music-engine/providers/wikidata';
import { cleanQuery, createCache, fail, fetchJson, handleError, ok, queryOf, rejectRequest, UpstreamError } from '../_lib/http.js';

/**
 * GET /api/youtube/official?title=…
 * Candidate official YouTube uploads for a song, found WITHOUT a YouTube API key:
 *   1. Wikidata (CC0) is asked which videos it records as the song's official video (P1651);
 *   2. each id is checked through YouTube's public oEmbed endpoint, which answers only for public
 *      videos whose owner allows embedding, and names the uploading channel.
 * The browser then accepts a candidate only if the strict matcher agrees it is the same song from
 * an official channel. Nothing is downloaded; playback stays in YouTube's embedded player.
 *
 * Wikidata asks API users for a descriptive User-Agent and modest request rates, so answers are
 * cached for a day here and at the CDN. A generic client name is sent (no personal details).
 */
const HEADERS = { 'User-Agent': 'SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)' };
const cache = createCache({ ttlMs: 24 * 3600_000, max: 500 });
const oembedCache = createCache({ ttlMs: 24 * 3600_000, max: 1000 });
const MAX_CHECKS = 4;

async function wikidata(params, fetchImpl) {
  const url = new URL(WIKIDATA_API);
  url.search = new URLSearchParams({ format: 'json', ...params }).toString();
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 8000, headers: HEADERS });
  if (status === 429) throw new UpstreamError('rate_limited', 503, 'Song lookups are busy. Try again in a minute.');
  if (status !== 200 || !body || body.error) throw new UpstreamError('upstream_error', 502, 'Wikidata did not answer.');
  return body;
}

/** An embeddable public video, or null (private, removed, not embeddable, or oEmbed refused). */
async function checkVideo(id, fetchImpl) {
  const cached = oembedCache.get(id); // null = checked and refused; undefined = not checked yet
  if (cached !== undefined) return cached;
  const url = new URL('https://www.youtube.com/oembed');
  url.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${id}`, format: 'json' }).toString();
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 8000 });
  if (status >= 500) throw new UpstreamError('upstream_error', 502, 'YouTube did not answer.');
  const track = status === 200 ? normalizeYouTubeOEmbed(id, body) : null;
  oembedCache.set(id, track);
  return track;
}

export async function findOfficialCandidates(title, { fetchImpl } = {}) {
  const key = title.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const found = await wikidata({ action: 'wbsearchentities', language: 'en', uselang: 'en', type: 'item', limit: '7', search: title }, fetchImpl);
  const ids = wikidataSearchIds(found);
  let videoIds = [];
  if (ids.length) {
    const entities = await wikidata({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels', languages: 'en' }, fetchImpl);
    videoIds = wikidataVideoIds(entities, { title, ids });
  }
  const checked = await Promise.all(videoIds.slice(0, MAX_CHECKS).map((id) => checkVideo(id, fetchImpl)));
  const candidates = checked.filter(Boolean);
  cache.set(key, candidates);
  return candidates;
}

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const title = cleanQuery(queryOf(req).get('title'));
  if (!title) return fail(res, 400, 'invalid_query', 'Provide a song title of 1–120 characters.');
  try {
    return ok(res, await findOfficialCandidates(title), { cacheSeconds: 86_400 });
  } catch (err) {
    return handleError(res, err);
  }
}
