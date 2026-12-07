/**
 * Provider-independent track contract.
 * Every provider adapter must map its catalogue items to this shape. Search metadata never
 * implies streaming rights: playback is governed only by `playback` and `license`.
 *
 * @typedef {'simulated' | 'direct-stream' | 'official-embed' | 'user-upload' | 'none'} PlaybackType
 * @typedef {'available' | 'demo-preview' | 'metadata-only' | 'region-blocked' | 'unavailable'} Availability
 *
 * @typedef {Object} Track
 * @property {string} id               SK-wide id: `${provider}:${providerTrackId}`
 * @property {string} provider         Provider id from the capability registry
 * @property {string} providerTrackId
 * @property {string} title
 * @property {string[]} artistIds      Performing artists
 * @property {string[]} composerIds    Empty when credits are not in licensed metadata
 * @property {string[]} lyricistIds    Empty when credits are not in licensed metadata
 * @property {string|null} albumId
 * @property {string|null} movieId
 * @property {number|null} year
 * @property {string|null} language     null for instrumentals
 * @property {string[]} genres
 * @property {string[]} moods           Editorial tags, never inferred about the listener
 * @property {number} durationSec
 * @property {{type: PlaybackType, streamable: boolean, url?: string, embedId?: string}} playback
 * @property {Availability} availability
 * @property {{streaming: boolean, download: boolean, note: string}} license
 * @property {string} attribution
 */

export const PLAYBACK_TYPES = ['simulated', 'direct-stream', 'official-embed', 'user-upload', 'none'];
export const AVAILABILITY = ['available', 'demo-preview', 'metadata-only', 'region-blocked', 'unavailable'];

const isString = (v) => typeof v === 'string' && v.length > 0;
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Validates a track against the contract. Returns a list of problems (empty when valid). */
export function validateTrack(track) {
  const problems = [];
  if (!track || typeof track !== 'object') return ['track must be an object'];
  for (const key of ['id', 'provider', 'providerTrackId', 'title', 'attribution']) {
    if (!isString(track[key])) problems.push(`${key} must be a non-empty string`);
  }
  for (const key of ['artistIds', 'composerIds', 'lyricistIds', 'genres', 'moods']) {
    if (!isStringArray(track[key])) problems.push(`${key} must be an array of strings`);
  }
  if (track.artistIds?.length === 0) problems.push('artistIds must not be empty');
  if (!(Number.isFinite(track.durationSec) && track.durationSec > 0)) problems.push('durationSec must be positive');
  if (track.year !== null && !Number.isInteger(track.year)) problems.push('year must be an integer or null');
  if (!PLAYBACK_TYPES.includes(track.playback?.type)) problems.push('playback.type is not supported');
  if (!AVAILABILITY.includes(track.availability)) problems.push('availability is not supported');
  if (typeof track.license?.streaming !== 'boolean' || typeof track.license?.download !== 'boolean') {
    problems.push('license must declare streaming and download permissions');
  }
  if (track.playback?.streamable && !track.license?.streaming) {
    problems.push('a track cannot be streamable without streaming permission');
  }
  return problems;
}
