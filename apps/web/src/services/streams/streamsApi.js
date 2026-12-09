import { normalizeSongQuery } from '@sk/music-engine/playback/youtubeRank';

/**
 * Client for SK's own /api functions. The browser never talks to YouTube's Data API or
 * Jamendo's API directly and never holds their credentials.
 */
async function getJson(path, { timeoutMs = 10_000, fetchImpl = globalThis.fetch } = {}) {
  try {
    const res = await fetchImpl(path, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) return { ok: false, error: { code: 'not_configured', message: 'Streaming API is not deployed.' } };
    return await res.json();
  } catch {
    return { ok: false, error: { code: 'network_error', message: 'Could not reach the streaming API.' } };
  }
}

const qs = (params) => new URLSearchParams(params).toString();

/**
 * Browser-side memory of free-text YouTube resolutions, so a song found once never spends
 * YouTube quota again on this device for 30 days (YouTube's limit for keeping API data without
 * refreshing), "not found" for 30 minutes.
 * Holds only public video ids and titles (no personal data). Bounded to 300 entries.
 */
const RESOLVE_KEY = 'sk-yt-resolve-v3'; // bumped when the server's ranking changes
const RESOLVE_TTL = { ok: 30 * 24 * 3600_000, miss: 30 * 60_000 };
export function createResolveCache({ storage = globalThis.localStorage, now = () => Date.now(), max = 300 } = {}) {
  const read = () => {
    try {
      return JSON.parse(storage?.getItem(RESOLVE_KEY) ?? '{}') ?? {};
    } catch {
      return {};
    }
  };
  return {
    get(key) {
      const hit = read()[key];
      if (!hit || now() - hit.at > (hit.ok ? RESOLVE_TTL.ok : RESOLVE_TTL.miss)) return null;
      return hit;
    },
    set(key, value, ok) {
      try {
        const all = read();
        all[key] = { ok, value, at: now() };
        const keys = Object.keys(all);
        for (const k of keys.slice(0, Math.max(0, keys.length - max))) delete all[k];
        storage?.setItem(RESOLVE_KEY, JSON.stringify(all));
      } catch {
        // storage full or blocked: the server cache still protects the quota
      }
    },
  };
}

export function createStreamsApi({ fetchImpl, resolveCache = createResolveCache() } = {}) {
  let providers = null;
  return {
    /** Cached for the session; a failed check is retried next time. */
    async providers() {
      if (providers) return providers;
      const res = await getJson('/api/providers', { fetchImpl });
      if (!res.ok) return { youtube: { search: false, embed: true, links: false }, jamendo: { search: false }, audius: { search: false }, error: res.error?.code ?? 'network_error' };
      providers = res.data;
      return providers;
    },
    searchYouTube: (q, limit = 8) => getJson(`/api/youtube/search?${qs({ q, limit })}`, { fetchImpl }),
    searchJamendo: (q, limit = 10) => getJson(`/api/jamendo/search?${qs({ q, limit })}`, { fetchImpl }),
    lookupYouTube: (id) => getJson(`/api/youtube/oembed?${qs({ id })}`, { fetchImpl }),
    // Keyless: official uploads that Wikidata records for this title, checked through oEmbed.
    officialYouTube: (title) => getJson(`/api/youtube/official?${qs({ title })}`, { fetchImpl, timeoutMs: 15_000 }),
    // Free, full-length artist uploads on Audius (no key).
    searchAudius: (q, limit = 10) => getJson(`/api/audius/search?${qs({ q, limit })}`, { fetchImpl }),
    /**
     * Any song by name → best embeddable YouTube video + ranked alternates. Called only on submit
     * or a voice command (never per keystroke), and remembered on this device.
     */
    async resolveYouTube(q, { region = 'IN' } = {}) {
      const key = `${region}|${normalizeSongQuery(q)}`;
      if (!key.split('|')[1]) return { ok: false, error: { code: 'invalid_query', message: 'Say or type a song name.' } };
      const hit = resolveCache.get(key);
      if (hit) return hit.ok ? { ok: true, data: hit.value, cached: true } : { ok: false, error: { code: 'no_match', message: 'No playable YouTube upload was found.' }, cached: true };
      const res = await getJson(`/api/youtube/resolve?${qs({ q: q.slice(0, 120), region })}`, { fetchImpl, timeoutMs: 15_000 });
      if (res.ok) resolveCache.set(key, res.data, true);
      else if (res.error?.code === 'no_match') resolveCache.set(key, null, false);
      return res;
    },
  };
}

/**
 * Discovery beyond the SK catalogue (Apple metadata, Wikipedia artist data, Internet Archive
 * netlabel music) through SK's own
 * /api/discover function. Successful answers are kept for the session, and identical requests in
 * flight are shared, so pages and the assistant never ask twice.
 */
export function createDiscoverApi({ fetchImpl, maxEntries = 120 } = {}) {
  const cache = new Map();
  const get = (path) => {
    if (cache.has(path)) return cache.get(path);
    const p = getJson(path, { fetchImpl, timeoutMs: 15_000 }).then((res) => {
      if (!res.ok) cache.delete(path); // a failure is retried next time
      return res;
    });
    cache.set(path, p);
    if (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return p;
  };
  return {
    search: (q, { country = 'IN', limit = 30 } = {}) => get(`/api/discover/search?${qs({ q: q.slice(0, 120), country, limit })}`),
    shelf: (id) => get(`/api/discover/shelf?${qs({ id })}`),
    album: (id, country = 'IN') => get(`/api/discover/album?${qs({ id, country })}`),
    artist: (id, country = 'IN') => get(`/api/discover/artist?${qs({ id, country })}`),
    artistInfo: (name) => get(`/api/discover/artist-info?${qs({ name: name.slice(0, 120) })}`),
    // Free, full-length netlabel music from the Internet Archive (Creative Commons).
    freeSearch: (q, page = 1) => get(`/api/discover/free-search?${qs({ q: q.slice(0, 120), page })}`),
    freeShelf: (id) => get(`/api/discover/free-shelf?${qs({ id })}`),
    freeRelease: (id) => get(`/api/discover/free-release?${qs({ id })}`),
    health: () => getJson('/api/health/providers', { fetchImpl, timeoutMs: 20_000 }),
  };
}

export const discoverApi = createDiscoverApi();

export const streamsApi = createStreamsApi();
