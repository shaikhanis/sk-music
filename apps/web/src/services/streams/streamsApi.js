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

export function createStreamsApi({ fetchImpl } = {}) {
  let providers = null;
  return {
    /** Cached for the session; a failed check is retried next time. */
    async providers() {
      if (providers) return providers;
      const res = await getJson('/api/providers', { fetchImpl });
      if (!res.ok) return { youtube: { search: false, embed: true, links: false }, jamendo: { search: false }, error: res.error?.code ?? 'network_error' };
      providers = res.data;
      return providers;
    },
    searchYouTube: (q, limit = 8) => getJson(`/api/youtube/search?${qs({ q, limit })}`, { fetchImpl }),
    searchJamendo: (q, limit = 10) => getJson(`/api/jamendo/search?${qs({ q, limit })}`, { fetchImpl }),
    lookupYouTube: (id) => getJson(`/api/youtube/oembed?${qs({ id })}`, { fetchImpl }),
    // Keyless: official uploads that Wikidata records for this title, checked through oEmbed.
    officialYouTube: (title) => getJson(`/api/youtube/official?${qs({ title })}`, { fetchImpl, timeoutMs: 15_000 }),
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
