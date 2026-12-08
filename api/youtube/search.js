import { normalizeYouTubeVideo } from '@sk/music-engine/providers/youtube';
import { cleanQuery, createCache, fail, fetchJson, handleError, intParam, ok, queryOf, rateLimited, rejectRequest, UpstreamError } from '../_lib/http.js';
import { SEARCH_COST, youtubeQuota } from '../_lib/youtubeQuota.js';

/**
 * GET /api/youtube/search?q=…&limit=1-10&region=IN
 * Music discovery through the YouTube Data API v3 (search.list + videos.list).
 * Returns SK tracks for EMBEDDABLE videos only; playback happens in the official IFrame player.
 * Quota: search.list costs 100 units and videos.list 1 unit (default 10,000 units/day). Answers
 * are cached; close to the daily limit only cached answers are served (see _lib/youtubeQuota.js),
 * and each client may start at most 10 new searches a minute.
 */
const API = 'https://www.googleapis.com/youtube/v3';
const cache = createCache();

function mapGoogleError(status, body) {
  const reason = body?.error?.errors?.[0]?.reason ?? '';
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return new UpstreamError('quota_exceeded', 503, 'YouTube search quota is used up for today.');
  if (status === 400 || status === 403) return new UpstreamError('provider_misconfigured', 503, 'YouTube search is not configured correctly.');
  return new UpstreamError('upstream_error', 502, 'YouTube did not return results.');
}

export async function searchYouTube({ q, limit, region, key, fetchImpl }) {
  const searchUrl = new URL(`${API}/search`);
  searchUrl.search = new URLSearchParams({ part: 'snippet', type: 'video', q, maxResults: String(limit), videoEmbeddable: 'true', videoSyndicated: 'true', videoCategoryId: '10', safeSearch: 'moderate', regionCode: region, key }).toString();
  const search = await fetchJson(searchUrl, { fetchImpl });
  if (search.status !== 200) throw mapGoogleError(search.status, search.body);
  const ids = (search.body?.items ?? []).map((i) => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];

  const videosUrl = new URL(`${API}/videos`);
  videosUrl.search = new URLSearchParams({ part: 'snippet,contentDetails,status,statistics', id: ids.join(','), maxResults: String(ids.length), key }).toString();
  const videos = await fetchJson(videosUrl, { fetchImpl });
  if (videos.status !== 200) throw mapGoogleError(videos.status, videos.body);
  const byId = new Map((videos.body?.items ?? []).map((v) => [v.id, v]));
  return ids.map((id) => normalizeYouTubeVideo(byId.get(id), { regionCode: region })).filter(Boolean);
}

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const params = queryOf(req);
  const q = cleanQuery(params.get('q'));
  if (!q) return fail(res, 400, 'invalid_query', 'Provide a search text of 1–120 characters.');
  const limit = intParam(params.get('limit'), { min: 1, max: 10, fallback: 8 });
  const region = /^[A-Z]{2}$/.test(params.get('region') ?? '') ? params.get('region') : 'IN';
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return fail(res, 503, 'provider_not_configured', 'YouTube search needs YOUTUBE_API_KEY on the server.');

  const cacheKey = `${q.toLowerCase()}|${limit}|${region}`;
  try {
    let tracks = cache.get(cacheKey);
    if (!tracks) {
      if (await youtubeQuota.nearLimit()) return fail(res, 503, 'quota_low', 'SK has used today’s free YouTube searches. Songs found before still play; new searches work again tomorrow.');
      if (rateLimited(req, { bucket: 'youtube-search', limit: 10 })) {
        res.setHeader('Retry-After', '60');
        return fail(res, 429, 'rate_limited', 'Too many new song searches. Try again in a minute.');
      }
      await youtubeQuota.add(SEARCH_COST);
      tracks = await searchYouTube({ q, limit, region, key });
      cache.set(cacheKey, tracks);
    }
    return ok(res, tracks, { cacheSeconds: 86_400 });
  } catch (err) {
    return handleError(res, err);
  }
}
