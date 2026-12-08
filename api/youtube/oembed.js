import { YOUTUBE_ID } from '@sk/api-contracts';
import { normalizeYouTubeOEmbed } from '@sk/music-engine/providers/youtube';
import { createCache, fail, fetchJson, handleError, ok, queryOf, rejectRequest } from '../_lib/http.js';

/**
 * GET /api/youtube/oembed?id=VIDEO_ID
 * Metadata for a YouTube link the listener pasted, from YouTube's public oEmbed endpoint
 * (no API key). oEmbed answers only for public/unlisted videos that allow embedding.
 */
const cache = createCache({ ttlMs: 24 * 3600_000 });

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const id = queryOf(req).get('id') ?? '';
  if (!YOUTUBE_ID.test(id)) return fail(res, 400, 'invalid_id', 'That is not a YouTube video id.');
  try {
    let track = cache.get(id);
    if (!track) {
      const url = new URL('https://www.youtube.com/oembed');
      url.search = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${id}`, format: 'json' }).toString();
      const { status, body } = await fetchJson(url);
      if (status === 401 || status === 403) return fail(res, 422, 'not_embeddable', 'The owner of this video does not allow it to be played on other sites.');
      if (status === 400 || status === 404) return fail(res, 404, 'not_found', 'This video is private, removed or does not exist.');
      if (status !== 200) return fail(res, 502, 'upstream_error', 'YouTube did not answer. Try again shortly.');
      track = normalizeYouTubeOEmbed(id, body);
      if (!track) return fail(res, 404, 'not_found', 'YouTube returned no details for this video.');
      cache.set(id, track);
    }
    return ok(res, track, { cacheSeconds: 86_400 });
  } catch (err) {
    return handleError(res, err);
  }
}
