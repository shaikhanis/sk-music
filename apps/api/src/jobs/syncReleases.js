import { normalizeYouTubeVideo } from '@sk/music-engine/providers/youtube';
import { OFFICIAL_LABEL_CHANNELS } from '@sk/music-engine/playback/selectSource';
import { normalize } from '@sk/shared';
import { CatalogueTrack, SyncRun } from '../models/index.js';

const API = 'https://www.googleapis.com/youtube/v3';
const labels = OFFICIAL_LABEL_CHANNELS.map((c) => normalize(c).replace(/[^a-z0-9 ]/g, ' ').trim());
const isOfficialChannel = (title) => {
  const t = normalize(title ?? '').replace(/[^a-z0-9 ]/g, ' ').trim();
  return /\s-\stopic$/i.test(title ?? '') || /vevo$/i.test(title ?? '') || labels.includes(t);
};

/**
 * New-release discovery through the YouTube Data API (search.list ordered by date, music
 * category, India). Only uploads from official channels are kept, and they arrive as
 * "pending" so an admin reviews them before they are featured. Nothing is downloaded.
 * Costs ~101 quota units per run.
 */
export async function syncReleases({ config, fetchImpl = globalThis.fetch, days = 7 }) {
  const run = await SyncRun.create({ job: 'releases.youtube', status: 'running' });
  const finish = (status, message, added = 0) => SyncRun.updateOne({ _id: run._id }, { status, message, added, finishedAt: new Date() }).then(() => ({ status, message, added }));
  if (!config.youtubeKey) return finish('skipped', 'YOUTUBE_API_KEY is not set on the server.');
  try {
    const after = new Date(Date.now() - days * 86_400_000).toISOString();
    const search = new URL(`${API}/search`);
    search.search = new URLSearchParams({ part: 'snippet', type: 'video', order: 'date', publishedAfter: after, videoCategoryId: '10', videoEmbeddable: 'true', regionCode: 'IN', relevanceLanguage: 'hi', maxResults: '50', q: 'official song', key: config.youtubeKey }).toString();
    const s = await fetchImpl(search, { signal: AbortSignal.timeout(10_000) });
    if (!s.ok) return finish('failed', `YouTube search responded ${s.status}.`);
    const items = ((await s.json()).items ?? []).filter((i) => i.id?.videoId && isOfficialChannel(i.snippet?.channelTitle));
    if (!items.length) return finish('succeeded', 'No new uploads from official channels.');
    const videos = new URL(`${API}/videos`);
    videos.search = new URLSearchParams({ part: 'snippet,contentDetails,status', id: items.map((i) => i.id.videoId).join(','), key: config.youtubeKey }).toString();
    const v = await fetchImpl(videos, { signal: AbortSignal.timeout(10_000) });
    if (!v.ok) return finish('failed', `YouTube videos responded ${v.status}.`);
    const tracks = ((await v.json()).items ?? []).map((video) => normalizeYouTubeVideo(video, { regionCode: 'IN' })).filter((t) => t && t.playbackAvailability === 'available');
    let added = 0;
    for (const track of tracks) {
      const r = await CatalogueTrack.updateOne({ trackId: track.id }, { $setOnInsert: { trackId: track.id, provider: 'youtube', track, source: 'sync', reviewStatus: 'pending' }, $set: { syncedAt: new Date() } }, { upsert: true });
      added += r.upsertedCount;
    }
    return finish('succeeded', `${tracks.length} official uploads checked.`, added);
  } catch (err) {
    return finish('failed', `Sync error: ${err?.name ?? 'Error'}`);
  }
}
