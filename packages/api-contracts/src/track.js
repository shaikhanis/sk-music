/**
 * Provider-independent track contract.
 *
 * Every provider adapter maps its items to this shape. Search metadata never implies
 * streaming rights: a track is playable only when `playbackType` names an authorised
 * player AND `rights.streaming` is true. The validator enforces that.
 *
 * @typedef {'youtube_embed' | 'direct_audio' | 'none'} PlaybackType
 *   youtube_embed — only through the official YouTube IFrame player (never extracted audio)
 *   direct_audio  — an authorised audio file played through HTMLAudioElement
 *   none          — metadata only; a playable version must be resolved from a provider
 *
 * @typedef {'available' | 'requires_resolution' | 'unavailable' | 'not_embeddable' | 'region_blocked'} PlaybackAvailability
 *
 * @typedef {Object} Rights
 * @property {boolean} streaming       May SK play it (through the stated player)?
 * @property {boolean} download        SK never offers downloads; always false today
 * @property {string}  license         Licence name, e.g. "CC BY-NC-SA 3.0" or "YouTube Terms of Service (embedded player)"
 * @property {string|null} licenseUrl
 * @property {string}  attribution     Text that must be shown with the track
 * @property {string|null} sourceUrl   Canonical page at the provider
 * @property {boolean} commercialUse   Whether the licence allows commercial use
 *
 * @typedef {Object} Track
 * @property {string} id               SK-wide id. External tracks: `${provider}:${providerTrackId}`
 * @property {string} title
 * @property {string} artist           Display string ("A, B")
 * @property {string[]} artistIds      Links to SK artist profiles (may be empty for provider tracks)
 * @property {string|null} album
 * @property {string|null} artwork     https URL of licensed artwork, or null (SK generates art)
 * @property {number} duration         Seconds; 0 when the provider reports it only at play time
 * @property {number} durationSec      Alias of `duration`, kept for existing UI code
 * @property {string} provider
 * @property {string} providerTrackId
 * @property {PlaybackType} playbackType
 * @property {PlaybackAvailability} playbackAvailability
 * @property {string|null} streamUrl   Only for direct_audio
 * @property {Rights} rights
 */

export const PLAYBACK_TYPES = ['youtube_embed', 'direct_audio', 'none'];
export const PLAYBACK_AVAILABILITY = ['available', 'requires_resolution', 'unavailable', 'not_embeddable', 'region_blocked'];
export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const isString = (v) => typeof v === 'string' && v.length > 0;
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isHttps = (v) => {
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

/** Validates a track against the contract. Returns a list of problems (empty when valid). */
export function validateTrack(track) {
  const problems = [];
  if (!track || typeof track !== 'object') return ['track must be an object'];
  for (const key of ['id', 'provider', 'providerTrackId', 'title', 'artist']) {
    if (!isString(track[key])) problems.push(`${key} must be a non-empty string`);
  }
  for (const key of ['artistIds', 'genres', 'moods']) {
    if (!isStringArray(track[key])) problems.push(`${key} must be an array of strings`);
  }
  if (!(Number.isFinite(track.duration) && track.duration >= 0)) problems.push('duration must be a number of seconds');
  if (track.durationSec !== track.duration) problems.push('durationSec must equal duration');
  if (track.year !== null && track.year !== undefined && !Number.isInteger(track.year)) problems.push('year must be an integer or null');
  if (track.album !== null && typeof track.album !== 'string') problems.push('album must be a string or null');
  if (track.artwork !== null && !isHttps(track.artwork)) problems.push('artwork must be an https URL or null');
  if (!PLAYBACK_TYPES.includes(track.playbackType)) problems.push('playbackType is not supported');
  if (!PLAYBACK_AVAILABILITY.includes(track.playbackAvailability)) problems.push('playbackAvailability is not supported');

  const rights = track.rights;
  if (!rights || typeof rights.streaming !== 'boolean' || typeof rights.download !== 'boolean' || typeof rights.commercialUse !== 'boolean') {
    problems.push('rights must declare streaming, download and commercialUse');
    return problems;
  }
  if (!isString(rights.license)) problems.push('rights.license is required');
  if (!isString(rights.attribution)) problems.push('rights.attribution is required');
  if (rights.download) problems.push('SK does not offer downloads');

  if (track.playbackType === 'none') {
    if (rights.streaming) problems.push('a metadata-only track cannot claim streaming rights');
    if (track.playbackAvailability === 'available') problems.push('a metadata-only track cannot be available for playback');
  } else if (track.playbackAvailability === 'available' && !rights.streaming) {
    problems.push('a playable track needs streaming permission');
  }
  if (track.playbackType === 'youtube_embed') {
    if (track.provider !== 'youtube') problems.push('youtube_embed tracks must come from the youtube provider');
    if (!YOUTUBE_ID.test(track.providerTrackId ?? '')) problems.push('youtube_embed needs a valid video id');
    if (track.streamUrl) problems.push('youtube_embed tracks must never carry a stream URL');
  }
  if (track.playbackType === 'direct_audio') {
    if (!isHttps(track.streamUrl)) problems.push('direct_audio needs an https streamUrl');
    if (!rights.licenseUrl) problems.push('direct_audio needs a licence URL');
  }
  return problems;
}

/** True when SK may start this exact track through an authorised player. */
export const isPlayable = (track) => Boolean(track) && track.playbackType !== 'none' && track.playbackAvailability === 'available' && track.rights?.streaming === true;
