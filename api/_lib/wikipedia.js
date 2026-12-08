import { artistInfoFromPage, imageCredit, pickArtistPage, wikipediaImageInfoUrl, wikipediaSearchUrl } from '@sk/music-engine/providers/wikipedia';
import { createCache, fetchJson, UpstreamError } from './http.js';

/** Wikimedia asks API clients to identify themselves. No personal details are sent. */
export const WIKI_HEADERS = { 'User-Agent': 'SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)', 'Api-User-Agent': 'SKMusic/1.0' };
const cache = createCache({ ttlMs: 7 * 86_400_000, max: 800 });

/** Article, free-licence photo and credit for an artist; null when no confident match exists. */
export async function fetchArtistInfo(name, { fetchImpl } = {}) {
  const key = name.toLowerCase();
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const search = await fetchJson(wikipediaSearchUrl(name), { fetchImpl, headers: WIKI_HEADERS, timeoutMs: 8000 });
  if (search.status !== 200) throw new UpstreamError('upstream_error', 502, 'Wikipedia did not answer.');
  const page = pickArtistPage(name, search.body?.query?.pages ?? []);
  let credit = null;
  if (page?.pageimage && page?.thumbnail) {
    const info = await fetchJson(wikipediaImageInfoUrl(page.pageimage), { fetchImpl, headers: WIKI_HEADERS, timeoutMs: 8000 });
    if (info.status === 200) credit = imageCredit(info.body);
  }
  const value = artistInfoFromPage(page, credit);
  cache.set(key, value);
  return value;
}
