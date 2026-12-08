import { AUDIUS_API, AUDIUS_APP_NAME, normalizeAudiusTrack } from '@sk/music-engine/providers/audius';
import { cleanQuery, createCache, fail, fetchJson, handleError, intParam, ok, queryOf, rejectRequest, UpstreamError } from '../_lib/http.js';

/**
 * GET /api/audius/search?q=…&limit=1-20
 * Free, full-length tracks that artists made streamable on Audius. No key; Audius asks apps to
 * name themselves with app_name. Only streamable, ungated tracks are returned as playable.
 */
const cache = createCache({ ttlMs: 6 * 3600_000, max: 300 });
const HEADERS = { 'User-Agent': 'SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)' };

export async function searchAudius({ q, limit, fetchImpl }) {
  const url = new URL(`${AUDIUS_API}/tracks/search`);
  url.search = new URLSearchParams({ query: q, limit: String(limit), app_name: AUDIUS_APP_NAME }).toString();
  const { status, body } = await fetchJson(url, { fetchImpl, timeoutMs: 8000, headers: HEADERS });
  if (status === 429) throw new UpstreamError('rate_limited', 503, 'Audius is busy. Try again in a minute.');
  if (status !== 200 || !Array.isArray(body?.data)) throw new UpstreamError('upstream_error', 502, 'Audius did not return results.');
  return body.data.map((item) => normalizeAudiusTrack(item)).filter((t) => t && t.rights.streaming);
}

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const params = queryOf(req);
  const q = cleanQuery(params.get('q'));
  if (!q) return fail(res, 400, 'invalid_query', 'Provide a search text of 1–120 characters.');
  const limit = intParam(params.get('limit'), { min: 1, max: 20, fallback: 10 });
  const key = `${q.toLowerCase()}|${limit}`;
  try {
    let tracks = cache.get(key);
    if (!tracks) {
      tracks = await searchAudius({ q, limit });
      cache.set(key, tracks);
    }
    return ok(res, tracks, { cacheSeconds: 21_600 });
  } catch (err) {
    return handleError(res, err);
  }
}
