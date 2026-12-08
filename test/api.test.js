import { afterEach, describe, expect, it, vi } from 'vitest';
import providersHandler from '../api/providers.js';
import youtubeSearchHandler, { searchYouTube } from '../api/youtube/search.js';
import oembedHandler from '../api/youtube/oembed.js';
import jamendoHandler, { searchJamendo } from '../api/jamendo/search.js';
import { cleanQuery, fetchJson } from '../api/_lib/http.js';

// Serverless function tests. Upstream providers are replaced by a recorded-shape fetchImpl:
// no network calls and no credentials are needed. 'test-key' is a dummy, not a real secret.
function call(handler, url, { method = 'GET', ip = '10.0.0.1' } = {}) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader: (k, v) => {
        headers[k.toLowerCase()] = v;
      },
      end: (body) => resolve({ status: res.statusCode, headers, body: JSON.parse(body) }),
    };
    handler({ method, url, headers: { 'x-forwarded-for': ip }, socket: {} }, res);
  });
}

const json = (status, body) => ({ status, json: async () => body });

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
});

describe('/api/providers', () => {
  it('reports configuration without revealing any value', async () => {
    process.env.YOUTUBE_API_KEY = 'test-key';
    delete process.env.JAMENDO_CLIENT_ID;
    const r = await call(providersHandler, '/api/providers');
    expect(r.body).toEqual({ ok: true, data: { youtube: { search: true, resolve: true, official: true, embed: true, links: true }, jamendo: { search: false }, audius: { search: true } } });
    expect(JSON.stringify(r.body)).not.toContain('test-key');
  });

  it('accepts GET only', async () => {
    const r = await call(providersHandler, '/api/providers', { method: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers.allow).toBe('GET');
  });
});

describe('/api/youtube/search', () => {
  it('needs a server-side key', async () => {
    delete process.env.YOUTUBE_API_KEY;
    const r = await call(youtubeSearchHandler, '/api/youtube/search?q=tum%20hi%20ho', { ip: '10.0.0.2' });
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('provider_not_configured');
  });

  it('validates the query', async () => {
    process.env.YOUTUBE_API_KEY = 'test-key';
    const r = await call(youtubeSearchHandler, `/api/youtube/search?q=${'x'.repeat(121)}`, { ip: '10.0.0.3' });
    expect(r.status).toBe(400);
    expect(cleanQuery('  a\u0000b  ')).toBe('a b');
  });

  it('asks YouTube for embeddable music videos and returns only official-embed tracks', async () => {
    const urls = [];
    const fetchImpl = async (url) => {
      urls.push(new URL(url));
      if (url.pathname.endsWith('/search')) return json(200, { items: [{ id: { videoId: 'Api00000001' } }] });
      return json(200, {
        items: [{ id: 'Api00000001', snippet: { title: 'Song', channelTitle: 'Singer - Topic', channelId: 'UC1', thumbnails: {} }, contentDetails: { duration: 'PT3M1S' }, status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' } }],
      });
    };
    const tracks = await searchYouTube({ q: 'song', limit: 5, region: 'IN', key: 'test-key', fetchImpl });
    expect(urls[0].searchParams.get('videoEmbeddable')).toBe('true');
    expect(urls[0].searchParams.get('videoCategoryId')).toBe('10');
    expect(tracks).toHaveLength(1);
    expect(tracks[0]).toMatchObject({ provider: 'youtube', playbackType: 'youtube_embed', streamUrl: null });
  });

  it('turns a used-up quota into a clear error', async () => {
    const fetchImpl = async () => json(403, { error: { errors: [{ reason: 'quotaExceeded' }] } });
    await expect(searchYouTube({ q: 'x', limit: 1, region: 'IN', key: 'test-key', fetchImpl })).rejects.toMatchObject({ code: 'quota_exceeded', status: 503 });
  });
});

describe('/api/youtube/oembed', () => {
  it('rejects anything that is not a video id', async () => {
    const r = await call(oembedHandler, '/api/youtube/oembed?id=../../etc', { ip: '10.0.0.4' });
    expect(r.status).toBe(400);
  });

  it('tells a busy YouTube apart from a removed video', async () => {
    const answers = { busyVideo0A: 429, goneVideo0A: 404, privVideo0A: 401 };
    vi.stubGlobal('fetch', async (url) => ({ status: answers[new URL(url).searchParams.get('url').split('v=')[1]], json: async () => ({}) }));
    try {
      const codes = {};
      for (const id of Object.keys(answers)) {
        const r = await call(oembedHandler, `/api/youtube/oembed?id=${id}`, { ip: '10.0.0.14' });
        codes[id] = [r.status, r.body?.error?.code];
      }
      expect(codes).toEqual({ busyVideo0A: [502, 'upstream_error'], goneVideo0A: [404, 'not_found'], privVideo0A: [422, 'not_embeddable'] });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('/api/jamendo/search', () => {
  it('needs a server-side client id', async () => {
    delete process.env.JAMENDO_CLIENT_ID;
    const r = await call(jamendoHandler, '/api/jamendo/search?q=ocean', { ip: '10.0.0.5' });
    expect(r.status).toBe(503);
  });

  it('keeps only licensed tracks with an https stream', async () => {
    const fetchImpl = async () =>
      json(200, {
        headers: { status: 'success' },
        results: [
          { id: '1', name: 'Licensed', duration: 100, artist_id: '1', artist_name: 'A', audio: 'https://prod-1.storage.jamendo.com/?trackid=1&format=mp32', license_ccurl: 'http://creativecommons.org/licenses/by/3.0/', shareurl: 'https://www.jamendo.com/track/1' },
          { id: '2', name: 'No licence', duration: 100, artist_id: '1', artist_name: 'A', audio: 'https://prod-1.storage.jamendo.com/?trackid=2&format=mp32', license_ccurl: '', shareurl: 'https://www.jamendo.com/track/2' },
        ],
      });
    const tracks = await searchJamendo({ q: 'x', limit: 5, clientId: 'test-id', fetchImpl });
    expect(tracks.map((t) => t.title)).toEqual(['Licensed']);
    expect(tracks[0].rights).toMatchObject({ streaming: true, download: false, commercialUse: false });
  });
});

describe('upstream calls', () => {
  it('never put the request URL (which may contain a key) into errors', async () => {
    const fetchImpl = async () => {
      throw new TypeError('fetch failed');
    };
    const err = await fetchJson(new URL('https://example.invalid/?key=test-key'), { fetchImpl }).catch((e) => e);
    expect(err.code).toBe('upstream_unreachable');
    expect(String(err.message)).not.toContain('test-key');
  });
});
