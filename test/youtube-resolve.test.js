import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeYouTubeVideo } from '@sk/music-engine';
import resolveHandler, { resolveQuery } from '../api/youtube/resolve.js';
import { createQuota, dailyLimit } from '../api/_lib/youtubeQuota.js';
import { createResolveStore, FAILURE_TTL_MS } from '../api/_lib/resolveStore.js';
import providersHandler from '../api/providers.js';

// YouTube Data API answers are recorded shapes; nothing here touches the network or a real key.
const video = (id, title, channelTitle, seconds = 245) =>
  normalizeYouTubeVideo({ id, snippet: { title, channelTitle, thumbnails: {} }, contentDetails: { duration: `PT${Math.floor(seconds / 60)}M${seconds % 60}S` }, status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' } });
const RESULTS = [video('Cover000001', 'Kesariya cover', 'Fan Covers'), video('Topic000001', 'Kesariya', 'Arijit Singh - Topic'), video('Label000001', 'Kesariya | Brahmastra | Official', 'Sony Music India'), video('Label000002', 'Kesariya (Full Song) Brahmastra', 'Sony Music India')];
const noDb = () => null;

function deps({ used = 0, search = vi.fn(async () => RESULTS) } = {}) {
  const quota = createQuota({ collection: noDb });
  if (used) quota.add(used);
  return { quota, store: createResolveStore({ collection: noDb }), search, key: 'test-key' };
}

describe('YouTube resolve (any song by name)', () => {
  it('returns the best embeddable video and ranked alternates', async () => {
    const d = deps();
    const out = await resolveQuery({ q: 'Kesariya chalao', ...d });
    expect(out.data).toMatchObject({ query: 'kesariya', videoId: 'Label000001', channel: 'Sony Music India' });
    expect(out.data.alternates).toEqual(expect.arrayContaining(['Topic000001', 'Label000002']));
    expect(out.data.alternates).not.toContain('Cover000001');
    expect(out.data.tracks).toHaveLength(3);
    expect(out.data.resolvedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(d.search).toHaveBeenCalledWith(expect.objectContaining({ q: 'kesariya', limit: 8 }));
  });

  it('cache hit: the same song asked another way spends no quota', async () => {
    const d = deps();
    await resolveQuery({ q: 'Kesariya chalao', ...d });
    const again = await resolveQuery({ q: 'play kesariya please', ...d });
    expect(again).toMatchObject({ cached: true, data: { videoId: 'Label000001' } });
    expect(d.search).toHaveBeenCalledTimes(1);
    expect(await d.quota.used()).toBe(101);
  });

  it('cache miss for a failure is short-lived', async () => {
    let t = 0;
    const store = createResolveStore({ collection: noDb, now: () => t });
    const search = vi.fn(async () => []);
    const d = { ...deps({ search }), store };
    expect((await resolveQuery({ q: 'unknown song', ...d })).error[0]).toBe('no_match');
    expect((await resolveQuery({ q: 'unknown song', ...d })).error[0]).toBe('no_match');
    expect(search).toHaveBeenCalledTimes(1);
    t = FAILURE_TTL_MS + 1;
    await resolveQuery({ q: 'unknown song', ...d });
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('near the daily quota, serves cached answers only', async () => {
    const d = deps();
    await resolveQuery({ q: 'kesariya', ...d });
    await d.quota.add(dailyLimit());
    expect((await resolveQuery({ q: 'kesariya', ...d })).data.videoId).toBe('Label000001');
    const fresh = await resolveQuery({ q: 'tum hi ho', ...d });
    expect(fresh.error).toEqual(['quota_low', 503, expect.stringContaining('tomorrow')]);
    expect(d.search).toHaveBeenCalledTimes(1);
  });

  it('without YOUTUBE_API_KEY, says how to fix it (cached answers still work)', async () => {
    const d = deps();
    const out = await resolveQuery({ q: 'kesariya', ...d, key: undefined });
    expect(out.error).toEqual(['provider_not_configured', 503, expect.stringContaining('YOUTUBE_API_KEY')]);
    expect(d.search).not.toHaveBeenCalled();
  });

  it('limits new searches per client', async () => {
    const d = deps();
    const out = await resolveQuery({ q: 'kesariya', ...d, allowSearch: () => false });
    expect(out.error[0]).toBe('rate_limited');
    expect(d.search).not.toHaveBeenCalled();
  });
});

describe('/api/youtube/resolve handler', () => {
  afterEach(() => vi.unstubAllEnvs());
  const call = (handler, url, ip = '10.0.1.1') =>
    new Promise((resolve) => {
      const headers = {};
      const res = { statusCode: 200, setHeader: (k, v) => (headers[k.toLowerCase()] = v), end: (b) => resolve({ status: res.statusCode, headers, body: JSON.parse(b) }) };
      handler({ method: 'GET', url, headers: { 'x-forwarded-for': ip }, socket: {} }, res);
    });

  it('never exposes the key and reports the no-key hint', async () => {
    vi.stubEnv('YOUTUBE_API_KEY', '');
    vi.stubEnv('MONGODB_URI', '');
    const r = await call(resolveHandler, '/api/youtube/resolve?q=Kesariya%20chalao');
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('provider_not_configured');
    expect(r.body.error.message).toContain('YOUTUBE_API_KEY');
  });

  it('rejects an empty request', async () => {
    expect((await call(resolveHandler, '/api/youtube/resolve?q=%20')).status).toBe(400);
  });

  it('/api/providers reports Audius and whether YouTube resolve is configured, never values', async () => {
    vi.stubEnv('YOUTUBE_API_KEY', 'secret-value');
    const r = await call(providersHandler, '/api/providers', '10.0.1.2');
    expect(r.body.data.youtube.resolve).toBe(true);
    expect(r.body.data.audius.search).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain('secret-value');
  });
});
