/**
 * Audius provider: free, full-length streaming of music that artists upload to Audius and make
 * streamable through Audius's public API (https://docs.audius.org). No key is needed; requests
 * name the app with `app_name`. Tracks play as direct audio from Audius's own stream endpoint:
 * nothing is downloaded or re-hosted by SK, and gated (paid or follower-only) tracks are refused.
 *
 * Anyone can upload to Audius, so for a catalogue song the strict matcher accepts an Audius
 * track only when the uploader is the song's artist AND Audius has verified that account.
 */
export const AUDIUS_PROVIDER_ID = 'audius';
export const AUDIUS_API = 'https://api.audius.co/v1';
export const AUDIUS_APP_NAME = 'SKMusic';
const AUDIUS_ID = /^[A-Za-z0-9]{2,24}$/;

const httpsOrNull = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);

/** Audius `tracks/search` item → SK track, or null when it is not usable. */
export function normalizeAudiusTrack(item, { apiBase = AUDIUS_API, appName = AUDIUS_APP_NAME } = {}) {
  if (!item || !AUDIUS_ID.test(item.id ?? '') || !item.title) return null;
  const user = item.user ?? {};
  const artist = String(user.name ?? user.handle ?? 'Audius artist').slice(0, 120);
  const streamable = item.is_streamable !== false && !item.is_stream_gated && !item.is_delete && !item.is_unlisted && !user.is_deactivated;
  const duration = Number.isFinite(item.duration) ? Math.round(item.duration) : 0;
  const permalink = typeof item.permalink === 'string' && item.permalink.startsWith('/') ? item.permalink : null;
  return {
    id: `${AUDIUS_PROVIDER_ID}:${item.id}`,
    title: String(item.title).slice(0, 200),
    artist,
    artistIds: [],
    album: null,
    artwork: httpsOrNull(item.artwork?.['480x480'] ?? item.artwork?.['150x150']),
    duration,
    durationSec: duration,
    year: item.release_date ? Number(String(item.release_date).slice(0, 4)) || null : null,
    genres: item.genre ? [String(item.genre).toLowerCase()] : [],
    moods: item.mood ? [String(item.mood).toLowerCase()] : [],
    provider: AUDIUS_PROVIDER_ID,
    providerTrackId: item.id,
    playbackType: 'direct_audio',
    playbackAvailability: streamable ? 'available' : 'unavailable',
    streamUrl: `${apiBase}/tracks/${encodeURIComponent(item.id)}/stream?app_name=${encodeURIComponent(appName)}`,
    rights: {
      streaming: streamable,
      download: false,
      commercialUse: false,
      license: 'Streamed with the artist’s permission through the Audius API',
      licenseUrl: 'https://audius.co/legal/terms-of-use',
      attribution: `${artist} on Audius`,
      sourceUrl: permalink ? `https://audius.co${permalink}` : 'https://audius.co',
    },
    sourceMeta: { channelTitle: artist, handle: user.handle ?? null, verified: Boolean(user.is_verified), adFree: true },
  };
}
