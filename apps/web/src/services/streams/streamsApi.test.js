import { describe, expect, it, vi } from 'vitest';
import { createResolveCache, createStreamsApi } from './streamsApi.js';

// A fake fetch and in-memory storage: no network, no real localStorage.
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
}
const reply = (body) => ({ headers: new Headers({ 'content-type': 'application/json' }), json: async () => body });

describe('YouTube resolve from the browser', () => {
  it('asks the server once per song, then answers from this device', async () => {
    const fetchImpl = vi.fn(async () => reply({ ok: true, data: { videoId: 'Topic000001', alternates: [], tracks: [] } }));
    const api = createStreamsApi({ fetchImpl, resolveCache: createResolveCache({ storage: memoryStorage() }) });
    expect((await api.resolveYouTube('Kesariya chalao')).data.videoId).toBe('Topic000001');
    expect((await api.resolveYouTube('play kesariya')).cached).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toMatch(/^\/api\/youtube\/resolve\?/); // never Google directly
  });

  it('remembers "not found" briefly and never caches quota or network errors', async () => {
    let now = 0;
    const cache = createResolveCache({ storage: memoryStorage(), now: () => now });
    const fetchImpl = vi.fn(async () => reply({ ok: false, error: { code: 'no_match' } }));
    const api = createStreamsApi({ fetchImpl, resolveCache: cache });
    await api.resolveYouTube('nothing here');
    await api.resolveYouTube('nothing here');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now = 31 * 60_000;
    await api.resolveYouTube('nothing here');
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    const busy = vi.fn(async () => reply({ ok: false, error: { code: 'quota_low' } }));
    const api2 = createStreamsApi({ fetchImpl: busy, resolveCache: createResolveCache({ storage: memoryStorage() }) });
    await api2.resolveYouTube('kesariya');
    await api2.resolveYouTube('kesariya');
    expect(busy).toHaveBeenCalledTimes(2);
  });
});
