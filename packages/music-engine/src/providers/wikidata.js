/**
 * Wikidata as a keyless pointer to official YouTube uploads.
 *
 * Wikidata (CC0) records the official music video of many songs as property P1651
 * ("YouTube video ID"). SK uses it only to find WHICH video to check: every id is then
 * confirmed through YouTube's public oEmbed endpoint (public and embeddable, and which channel
 * uploaded it), and the player accepts it only if the strict matcher (`scoreCandidate`) agrees
 * that it is the same song from an official channel. A Wikidata entry is never trusted alone.
 */
import { YOUTUBE_ID } from '@sk/api-contracts';
import { titleMatches } from '../playback/selectSource.js';

export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
export const WIKIDATA_ITEM = /^Q\d{1,12}$/;
const YOUTUBE_VIDEO_ID = 'P1651';

/** Wikidata search answer → item ids, in Wikidata's ranking. */
export function wikidataSearchIds(json, { limit = 7 } = {}) {
  const items = Array.isArray(json?.search) ? json.search : [];
  return items
    .map((i) => i?.id)
    .filter((id) => typeof id === 'string' && WIKIDATA_ITEM.test(id))
    .slice(0, limit);
}

/**
 * Entities answer → YouTube video ids of items whose English label names the song: one title
 * contains the other ("Munni Badnaam" on Apple, "Munni Badnaam Hui" on Wikidata). Items for
 * other things that share words with the title (films, albums, people) rarely carry P1651, and
 * every id is still checked by oEmbed and by the strict matcher (same song, official channel,
 * the artist or film named, not another version) before it can play.
 */
export function wikidataVideoIds(json, { title, ids = Object.keys(json?.entities ?? {}), limit = 6 } = {}) {
  const out = [];
  for (const id of ids) {
    const entity = json?.entities?.[id];
    const label = entity?.labels?.en?.value;
    if (!label || !title || !(titleMatches(title, label) || titleMatches(label, title))) continue;
    for (const claim of entity.claims?.[YOUTUBE_VIDEO_ID] ?? []) {
      // Deprecated statements are ones Wikidata editors marked as wrong or outdated.
      if (claim?.rank === 'deprecated') continue;
      const value = claim?.mainsnak?.datavalue?.value;
      if (typeof value === 'string' && YOUTUBE_ID.test(value) && !out.includes(value)) out.push(value);
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
