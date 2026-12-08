/**
 * YouTube provider: maps YouTube Data API v3 `videos` resources (and oEmbed responses) to the
 * SK track contract. Playback is ONLY through the official IFrame player: these tracks never
 * carry a stream URL, and nothing here touches media files.
 */
import { YOUTUBE_ID } from '@sk/api-contracts';

export const YOUTUBE_PROVIDER_ID = 'youtube';
const LICENSE = 'YouTube Terms of Service (official embedded player)';
const LICENSE_URL = 'https://www.youtube.com/t/terms';

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&#039;': "'", '&lt;': '<', '&gt;': '>' };
export const decodeEntities = (s = '') => s.replace(/&(amp|quot|#39|#039|lt|gt);/g, (m) => ENTITIES[m] ?? m);

/** ISO 8601 duration ("PT1H2M3S") → seconds. */
export function parseIsoDuration(iso = '') {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [, d = 0, h = 0, min = 0, s = 0] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

const bestThumb = (thumbs = {}) => (thumbs.high ?? thumbs.medium ?? thumbs.standard ?? thumbs.default)?.url ?? null;
const httpsOrNull = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);

function availabilityOf(video, regionCode) {
  const status = video.status ?? {};
  if (status.uploadStatus && status.uploadStatus !== 'processed') return 'unavailable';
  if (status.privacyStatus && !['public', 'unlisted'].includes(status.privacyStatus)) return 'unavailable';
  if (status.embeddable === false) return 'not_embeddable';
  if (video.snippet?.liveBroadcastContent && video.snippet.liveBroadcastContent !== 'none') return 'unavailable';
  const restriction = video.contentDetails?.regionRestriction;
  if (regionCode && restriction) {
    if (restriction.blocked?.includes(regionCode)) return 'region_blocked';
    if (restriction.allowed && !restriction.allowed.includes(regionCode)) return 'region_blocked';
  }
  return 'available';
}

/** Data API `videos.list` item (parts: snippet, contentDetails, status) → SK track. */
export function normalizeYouTubeVideo(video, { regionCode = null } = {}) {
  if (!video || !YOUTUBE_ID.test(video.id ?? '')) return null;
  const snippet = video.snippet ?? {};
  const duration = parseIsoDuration(video.contentDetails?.duration);
  const channel = decodeEntities(snippet.channelTitle ?? 'YouTube channel');
  const availability = availabilityOf(video, regionCode);
  return {
    id: `${YOUTUBE_PROVIDER_ID}:${video.id}`,
    title: decodeEntities(snippet.title ?? 'Untitled video'),
    artist: channel.replace(/\s+-\s+Topic$/i, ''),
    artistIds: [],
    album: null,
    artwork: httpsOrNull(bestThumb(snippet.thumbnails)),
    duration,
    durationSec: duration,
    year: snippet.publishedAt ? Number(snippet.publishedAt.slice(0, 4)) : null,
    genres: [],
    moods: [],
    provider: YOUTUBE_PROVIDER_ID,
    providerTrackId: video.id,
    playbackType: 'youtube_embed',
    playbackAvailability: availability,
    streamUrl: null,
    rights: {
      streaming: availability === 'available',
      download: false,
      commercialUse: false,
      license: LICENSE,
      licenseUrl: LICENSE_URL,
      attribution: `${channel} on YouTube`,
      sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
    },
    sourceMeta: {
      channelTitle: channel,
      channelId: snippet.channelId ?? null,
      licensedContent: Boolean(video.contentDetails?.licensedContent),
      // Public view count (videos.list `statistics`, no extra quota): ranks the well-known
      // original above a little-known song that shares its title.
      viewCount: Number.isFinite(Number(video.statistics?.viewCount)) && video.statistics?.viewCount !== undefined ? Number(video.statistics.viewCount) : null,
    },
  };
}

/** oEmbed response for a pasted link → SK track (duration arrives from the player). */
export function normalizeYouTubeOEmbed(videoId, oembed) {
  if (!YOUTUBE_ID.test(videoId ?? '') || !oembed?.title) return null;
  const channel = decodeEntities(oembed.author_name ?? 'YouTube channel');
  return {
    id: `${YOUTUBE_PROVIDER_ID}:${videoId}`,
    title: decodeEntities(oembed.title),
    artist: channel.replace(/\s+-\s+Topic$/i, ''),
    artistIds: [],
    album: null,
    artwork: httpsOrNull(oembed.thumbnail_url),
    duration: 0,
    durationSec: 0,
    year: null,
    genres: [],
    moods: [],
    provider: YOUTUBE_PROVIDER_ID,
    providerTrackId: videoId,
    playbackType: 'youtube_embed',
    // oEmbed only answers for embeddable public/unlisted videos; the player reports anything else.
    playbackAvailability: 'available',
    streamUrl: null,
    rights: {
      streaming: true,
      download: false,
      commercialUse: false,
      license: LICENSE,
      licenseUrl: LICENSE_URL,
      attribution: `${channel} on YouTube`,
      sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
    },
    sourceMeta: { channelTitle: channel, channelId: null, licensedContent: false },
  };
}

/** Extracts a video id from youtube.com / youtu.be / music.youtube.com links. */
export function parseYouTubeUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^www\.|^m\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (['youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = /^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(url.pathname);
      id = m?.[1] ?? null;
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}
