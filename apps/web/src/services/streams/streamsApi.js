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
  };
}

export const streamsApi = createStreamsApi();
