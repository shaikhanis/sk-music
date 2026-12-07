import { normalizeJamendoTrack } from '@sk/music-engine/providers/jamendo';
import { cleanQuery, createCache, fail, fetchJson, handleError, intParam, ok, queryOf, rejectRequest, UpstreamError } from '../_lib/http.js';

/**
 * GET /api/jamendo/search?q=…&limit=1-20
 * Creative Commons tracks from the Jamendo API v3. Only tracks with a recognisable licence and
 * an https audio stream are returned as playable. Requires JAMENDO_CLIENT_ID.
 */
const cache = createCache();

export async function searchJamendo({ q, limit, clientId, fetchImpl }) {
  const url = new URL('https://api.jamendo.com/v3.0/tracks/');
  url.search = new URLSearchParams({ client_id: clientId, format: 'json', limit: String(limit), search: q, include: 'licenses musicinfo', audioformat: 'mp32', imagesize: '300' }).toString();
  const { status, body } = await fetchJson(url, { fetchImpl });
  if (status !== 200 || body?.headers?.status !== 'success') {
    const code = body?.headers?.code;
    if (code === 5 || code === 6 || status === 401) throw new UpstreamError('provider_misconfigured', 503, 'Jamendo is not configured correctly.');
    throw new UpstreamError('upstream_error', 502, 'Jamendo did not return results.');
  }
  return (body.results ?? []).map(normalizeJamendoTrack).filter((t) => t && t.playbackType === 'direct_audio');
}

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const params = queryOf(req);
  const q = cleanQuery(params.get('q'));
  if (!q) return fail(res, 400, 'invalid_query', 'Provide a search text of 1–120 characters.');
  const limit = intParam(params.get('limit'), { min: 1, max: 20, fallback: 10 });
  const clientId = process.env.JAMENDO_CLIENT_ID;
  if (!clientId) return fail(res, 503, 'provider_not_configured', 'Jamendo needs JAMENDO_CLIENT_ID on the server.');

  const cacheKey = `${q.toLowerCase()}|${limit}`;
  try {
    let tracks = cache.get(cacheKey);
    if (!tracks) {
      tracks = await searchJamendo({ q, limit, clientId });
      cache.set(cacheKey, tracks);
    }
    return ok(res, tracks, { cacheSeconds: 21_600 });
  } catch (err) {
    return handleError(res, err);
  }
}
