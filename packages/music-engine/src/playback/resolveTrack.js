/**
 * The one playback resolution order for SK, shared by the web player and tests.
 *
 *   1. free:      free licensed full-length audio (Internet Archive netlabels, Jamendo, Audius),
 *                 ad-free, when a confident match for the artist's own recording exists;
 *   2. catalogue: a source already verified for this song (the curated official YouTube upload);
 *   3. youtube:   the official YouTube IFrame player: an official upload known to Wikidata, then a
 *                 YouTube Data API search (server-side key, cached, quota-guarded), with ranked
 *                 alternates to try when an embed is refused.
 *
 * Each tier is a function supplied by the caller, so this file stays free of network code. A tier
 * answers a resolved source, an "unavailable" reason, or null (nothing to say). The first resolved
 * answer wins; otherwise the most useful reason is reported. Apple's 30-second preview is NOT a
 * tier: the caller falls back to it only after every tier here came back empty.
 */
export const TIER_ORDER = ['free', 'catalogue', 'youtube'];

/** Most useful first: what the listener can act on beats a generic "nothing found". */
export const REASON_PRIORITY = ['quota_exceeded', 'quota_low', 'youtube_disabled', 'not_configured', 'network_error', 'no_authorized_match', 'unavailable'];

export function pickReason(reasons = []) {
  const known = REASON_PRIORITY.find((r) => reasons.includes(r));
  return known ?? reasons.find(Boolean) ?? 'no_authorized_match';
}

/** Badge for a playable source: 'ad-free' | 'youtube' | 'preview' | null. */
export function sourceBadge(source) {
  if (!source || source.playbackType === 'none') return null;
  if (source.playbackType === 'youtube_embed') return 'youtube';
  if (source.isPreview || String(source.id ?? '').startsWith('itunes-preview:')) return 'preview';
  return source.playbackType === 'direct_audio' ? 'ad-free' : null;
}

/**
 * @param {string|object} input a free-text request or a track
 * @param {{tiers: {name: string, run: (input: any) => Promise<object|null>}[]}} options
 * @returns {Promise<{status: 'resolved', source: object, alternates: object[], why: string|null, tier: string}
 *   | {status: 'unavailable', reason: string, tried: string[]}>}
 */
export async function resolveTrack(input, { tiers = [] } = {}) {
  const ordered = [...tiers].sort((a, b) => TIER_ORDER.indexOf(a.name) - TIER_ORDER.indexOf(b.name));
  const reasons = [];
  const tried = [];
  for (const tier of ordered) {
    tried.push(tier.name);
    let result;
    try {
      result = await tier.run(input);
    } catch {
      result = { status: 'unavailable', reason: 'network_error' };
    }
    if (!result) continue;
    if (result.status === 'resolved' && result.source) {
      return { status: 'resolved', source: result.source, alternates: result.alternates ?? [], why: result.why ?? null, tier: tier.name };
    }
    if (result.reason) reasons.push(result.reason);
  }
  return { status: 'unavailable', reason: pickReason(reasons), tried };
}
