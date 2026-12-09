import { normalizeSongQuery, rankYouTubeResults } from '@sk/music-engine/playback/youtubeRank';
import { cleanQuery, fail, handleError, ok, queryOf, rateLimited, rejectRequest } from '../_lib/http.js';
import { resolveStore } from '../_lib/resolveStore.js';
import { SEARCH_COST, youtubeQuota } from '../_lib/youtubeQuota.js';
import { searchYouTube } from './search.js';

/**
 * GET /api/youtube/resolve?q=…&region=IN
 * Any song the listener asks for by name → the best embeddable YouTube video plus 2–3 ranked
 * alternates (tried in turn if an embed is refused). Official channels rank first; covers,
 * remixes, karaoke, lyric edits, slowed/8D edits and status clips are pushed out unless asked for.
 *
 * Quota: the free YouTube Data API allows about 99 searches a day. The request is normalised
 * ("Kesariya chalao" → "kesariya") and the answer cached (30 days when found, the YouTube API data limit; 30 minutes when not),
 * in MongoDB when MONGODB_URI is set. Close to the daily limit only cached answers are served.
 * Each client may start at most 10 new searches a minute. The key never leaves the server.
 */
const MISS_LIMIT = { bucket: 'youtube-search', limit: 10 };

export function buildResolution(query, tracks) {
  const { best, alternates } = rankYouTubeResults(query, tracks, { limit: 3 });
  if (!best) return null;
  return {
    query,
    videoId: best.providerTrackId,
    alternates: alternates.map((t) => t.providerTrackId),
    title: best.title,
    channel: best.sourceMeta?.channelTitle ?? best.artist,
    resolvedAt: new Date().toISOString(),
    tracks: [best, ...alternates],
  };
}

export async function resolveQuery({ q, region = 'IN', key, quota = youtubeQuota, store = resolveStore, search = searchYouTube, allowSearch = () => true }) {
  const query = normalizeSongQuery(q);
  if (!query) return { error: ['invalid_query', 400, 'Say or type a song name.'] };
  const cacheKey = `v3|${region}|${query}`; // v3: exact title, no mixes, view counts
  const cached = await store.get(cacheKey);
  if (cached) return cached.ok ? { data: cached.value, cached: true } : { error: ['no_match', 404, `No playable YouTube upload was found for “${query}”.`] };
  if (!key) return { error: ['provider_not_configured', 503, 'Finding songs on YouTube needs YOUTUBE_API_KEY on the server (free). Pasted YouTube links still work.'] };
  if (await quota.nearLimit()) return { error: ['quota_low', 503, 'SK has used today’s free YouTube searches. Songs found before still play; new searches work again tomorrow.'] };
  if (!allowSearch()) return { error: ['rate_limited', 429, 'Too many new song searches. Try again in a minute.'] };
  await quota.add(SEARCH_COST);
  const tracks = await search({ q: query, limit: 8, region, key });
  const data = buildResolution(query, tracks);
  await store.set(cacheKey, data, { ok: Boolean(data) });
  return data ? { data, cached: false } : { error: ['no_match', 404, `No playable YouTube upload was found for “${query}”.`] };
}

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const params = queryOf(req);
  const q = cleanQuery(params.get('q'));
  if (!q) return fail(res, 400, 'invalid_query', 'Provide a song name of 1–120 characters.');
  const region = /^[A-Z]{2}$/.test(params.get('region') ?? '') ? params.get('region') : 'IN';
  try {
    const out = await resolveQuery({ q, region, key: process.env.YOUTUBE_API_KEY, allowSearch: () => !rateLimited(req, MISS_LIMIT) });
    if (out.error) {
      const [code, status, message] = out.error;
      if (status === 429) res.setHeader('Retry-After', '60');
      return fail(res, status, code, message);
    }
    return ok(res, out.data, { cacheSeconds: 86_400 });
  } catch (err) {
    if (err?.code === 'quota_exceeded') await youtubeQuota.add(10_000).catch(() => null); // Google says the day's quota is gone
    return handleError(res, err);
  }
}
