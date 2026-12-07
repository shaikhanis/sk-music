/**
 * Jamendo provider: maps Jamendo API v3 `/tracks` items to the SK track contract.
 * Jamendo hosts music published by its artists under Creative Commons licences and allows
 * streaming through its API under the Jamendo API Terms of Use (non-commercial use; commercial
 * use needs a separate agreement with Jamendo). Attribution and licence are always kept.
 */
export const JAMENDO_PROVIDER_ID = 'jamendo';

/** "https://creativecommons.org/licenses/by-nc-sa/3.0/" → "CC BY-NC-SA 3.0". */
export function licenseNameFromUrl(url) {
  const m = /creativecommons\.org\/(?:licenses|publicdomain)\/([a-z-]+)\/(\d\.\d)/i.exec(url ?? '');
  if (!m) return null;
  if (m[1].toLowerCase() === 'zero') return `CC0 ${m[2]}`;
  return `CC ${m[1].toUpperCase()} ${m[2]}`;
}

const isHttps = (url) => typeof url === 'string' && url.startsWith('https://');

/** Jamendo `/tracks` item → SK track, or null when it cannot be streamed with clear rights. */
export function normalizeJamendoTrack(item) {
  if (!item?.id || !item.name) return null;
  const licenseUrl = isHttps(item.license_ccurl) ? item.license_ccurl : item.license_ccurl?.replace(/^http:/, 'https:');
  const license = licenseNameFromUrl(licenseUrl);
  const streamUrl = isHttps(item.audio) ? item.audio : null;
  const duration = Number(item.duration) || 0;
  const artist = item.artist_name || 'Unknown artist';
  // Without a recognisable licence or an https stream we do not treat the track as playable.
  const playable = Boolean(license && streamUrl);
  const year = /^\d{4}/.test(item.releasedate ?? '') ? Number(item.releasedate.slice(0, 4)) : null;
  return {
    id: `${JAMENDO_PROVIDER_ID}:${item.id}`,
    title: item.name,
    artist,
    artistIds: [],
    album: item.album_name || null,
    artwork: isHttps(item.album_image) ? item.album_image : isHttps(item.image) ? item.image : null,
    duration,
    durationSec: duration,
    year,
    genres: [],
    moods: [],
    provider: JAMENDO_PROVIDER_ID,
    providerTrackId: String(item.id),
    playbackType: playable ? 'direct_audio' : 'none',
    playbackAvailability: playable ? 'available' : 'unavailable',
    streamUrl: playable ? streamUrl : null,
    rights: {
      streaming: playable,
      download: false,
      commercialUse: false, // Jamendo API terms: non-commercial unless licensed separately
      license: license ?? 'Unknown licence',
      licenseUrl: licenseUrl ?? null,
      attribution: `“${item.name}” by ${artist}${license ? `, licensed under ${license}` : ''}, via Jamendo`,
      sourceUrl: isHttps(item.shareurl) ? item.shareurl : `https://www.jamendo.com/track/${item.id}`,
    },
    sourceMeta: { channelTitle: artist, artistId: item.artist_id ?? null, licensedContent: true },
  };
}
