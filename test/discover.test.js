import { afterEach, describe, expect, it, vi } from 'vitest';
import discoverHandler from '../api/discover/[op].js';
import healthHandler, { checkProviders } from '../api/health/providers.js';

// Upstream calls are answered by a recorded-shape fake fetch: no network, no credentials.
// 'test-key' below is a dummy value, not a real secret.
function call(handler, url, { method = 'GET', ip = '10.0.0.2' } = {}) {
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

const json = (status, body) => ({ status, json: async () => body, headers: new Headers({ 'content-type': 'application/json' }) });
const song = (id, name, artist, collection, artistId = 1, collectionId = 500) => ({
  kind: 'song',
  wrapperType: 'track',
  trackId: id,
  trackName: name,
  artistName: artist,
  artistId,
  collectionId,
  collectionName: collection,
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg',
  previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a',
  releaseDate: '2024-02-01T00:00:00Z',
  trackTimeMillis: 200000,
  primaryGenreName: 'Pop',
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/api/discover', () => {
  it('searches Apple’s catalogue and answers with metadata only', async () => {
    const seen = [];
    vi.stubGlobal('fetch', async (url) => {
      const u = new URL(url);
      seen.push(u);
      if (u.searchParams.get('entity') === 'musicArtist') return json(200, { results: [{ wrapperType: 'artist', artistId: 1, artistName: 'Ali Sethi' }] });
      return json(200, { results: [song(11, 'Pasoori', 'Ali Sethi & Shae Gill', 'Coke Studio Season 14'), song(11, 'Pasoori', 'Ali Sethi & Shae Gill', 'Coke Studio Season 14')] });
    });
    const r = await call(discoverHandler, '/api/discover/search?q=pasoori%20unique1&country=pk&limit=5');
    expect(r.status).toBe(200);
    expect(r.body.data.country).toBe('PK');
    expect(r.body.data.songs).toHaveLength(1); // the duplicate is dropped
    expect(r.body.data.songs[0]).toMatchObject({ id: 'itunes:11', playbackType: 'none' });
    expect(r.body.data.albums[0]).toMatchObject({ id: '500', title: 'Coke Studio Season 14' });
    expect(r.body.data.artists[0]).toMatchObject({ id: '1', name: 'Ali Sethi' });
    expect(seen.every((u) => u.origin === 'https://itunes.apple.com')).toBe(true);
    expect(r.headers['cache-control']).toMatch(/s-maxage=\d+/);
  });

  it('validates input before calling Apple', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect((await call(discoverHandler, '/api/discover/search?q=')).status).toBe(400);
    expect((await call(discoverHandler, '/api/discover/album?id=../../etc')).status).toBe(400);
    expect((await call(discoverHandler, '/api/discover/artist?id=12345678901234')).status).toBe(400);
    expect((await call(discoverHandler, '/api/discover/shelf?id=__proto__')).status).toBe(404);
    expect((await call(discoverHandler, '/api/discover/unknown')).status).toBe(404);
    expect((await call(discoverHandler, '/api/discover/search?q=x', { method: 'POST' })).status).toBe(405);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports Apple’s rate limit as a temporary error', async () => {
    vi.stubGlobal('fetch', async () => json(403, {}));
    const r = await call(discoverHandler, '/api/discover/search?q=rate%20limited%20unique2');
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('rate_limited');
  });

  it('fills an editorial shelf with songs that fit it', async () => {
    vi.stubGlobal('fetch', async () =>
      json(200, { results: [song(21, 'Pasoori', 'Ali Sethi', 'Coke Studio Season 14'), song(22, 'Other', 'X', 'Coke Studio Bharat'), song(23, 'Elsewhere', 'Y', 'Some Album')] }),
    );
    const r = await call(discoverHandler, '/api/discover/shelf?id=coke-studio-pakistan');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: 'coke-studio-pakistan', source: 'editorial' });
    expect(r.body.data.songs.map((s) => s.title)).toEqual(['Pasoori']);
  });

  it('lists an artist’s own releases, not compilations by others', async () => {
    vi.stubGlobal('fetch', async (url) => {
      const u = new URL(url);
      if (u.hostname.endsWith('wikipedia.org')) return json(200, { query: { pages: [] } });
      if (u.searchParams.get('entity') === 'album') {
        return json(200, {
          results: [
            { wrapperType: 'artist', artistId: 77, artistName: 'Hasan Raheem' },
            { wrapperType: 'collection', collectionId: 1, collectionName: 'Joona', artistId: 77, artistName: 'Hasan Raheem', releaseDate: '2023-01-01T00:00:00Z' },
            { wrapperType: 'collection', collectionId: 2, collectionName: 'Peech Gaye - Single', artistId: 77, artistName: 'Hasan Raheem', releaseDate: '2024-01-01T00:00:00Z' },
            { wrapperType: 'collection', collectionId: 3, collectionName: 'Pakistan Hits', artistId: 99, artistName: 'Various Artists', releaseDate: '2025-01-01T00:00:00Z' },
          ],
        });
      }
      return json(200, { results: [{ wrapperType: 'artist', artistId: 77, artistName: 'Hasan Raheem' }, song(31, 'Joona', 'Hasan Raheem', 'Joona', 77, 1)] });
    });
    const r = await call(discoverHandler, '/api/discover/artist?id=77');
    expect(r.status).toBe(200);
    expect(r.body.data.artist).toMatchObject({ id: '77', name: 'Hasan Raheem' });
    expect(r.body.data.albums.map((a) => a.id)).toEqual(['1']);
    expect(r.body.data.singles.map((a) => a.id)).toEqual(['2']);
    expect(r.body.data.info).toBeNull();
  });
});

describe('/api/discover charts (mocked iTunes Store feed)', () => {
  it('lists a country’s chart in chart order', async () => {
    const seen = [];
    vi.stubGlobal('fetch', async (url) => {
      const u = new URL(url);
      seen.push(u);
      if (u.pathname.includes('/rss/topsongs/')) {
        return json(200, { feed: { entry: ['42', '41', '43'].map((id) => ({ id: { attributes: { 'im:id': id } } })) } });
      }
      // Lookup answers in its own order; the shelf keeps the chart's.
      return json(200, { results: [song(41, 'Second', 'B', 'Two'), song(43, 'Third', 'C', 'Three'), song(42, 'First', 'A', 'One')] });
    });
    const r = await call(discoverHandler, '/api/discover/shelf?id=top-india');
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: 'top-india', source: 'chart' });
    expect(r.body.data.songs.map((s) => s.title)).toEqual(['First', 'Second', 'Third']);
    expect(seen[0].pathname).toBe('/in/rss/topsongs/limit=50/json');
    expect(seen[1].searchParams.get('id')).toBe('42,41,43');
    expect(r.headers['cache-control']).toMatch(/s-maxage=10800/);
  });
});

describe('/api/discover free music (mocked archive.org answers)', () => {
  const doc = (identifier, licenseurl = 'https://creativecommons.org/licenses/by-nc/3.0/') => ({ identifier, title: `Release ${identifier}`, creator: 'Artist', licenseurl, year: '2012' });

  it('searches netlabel releases with a safe query, and drops unlicensed ones', async () => {
    const seen = [];
    vi.stubGlobal('fetch', async (url) => {
      seen.push(new URL(url));
      return json(200, { response: { numFound: 2, docs: [doc('rel_a'), doc('rel_b', null)] } });
    });
    const r = await call(discoverHandler, '/api/discover/free-search?q=lofi%20OR%20collection%3A*%20unique3&page=2');
    expect(r.status).toBe(200);
    expect(r.body.data.items.map((i) => i.id)).toEqual(['rel_a']);
    expect(r.body.data.page).toBe(2);
    const q = seen[0].searchParams.get('q');
    expect(seen[0].origin).toBe('https://archive.org');
    expect(q).toContain('collection:netlabels');
    expect(q.match(/collection:/g)).toHaveLength(1);
    expect(seen[0].searchParams.get('rows')).toBe('12');
  });

  it('opens a curated shelf, and refuses unknown ones', async () => {
    vi.stubGlobal('fetch', async () => json(200, { response: { numFound: 1, docs: [doc('rel_c')] } }));
    const r = await call(discoverHandler, '/api/discover/free-shelf?id=free-jazz');
    expect(r.body.data).toMatchObject({ id: 'free-jazz', source: 'archive', items: [{ id: 'rel_c' }] });
    expect((await call(discoverHandler, '/api/discover/free-shelf?id=__proto__')).status).toBe(404);
  });

  it('opens a release with its playable tracks', async () => {
    vi.stubGlobal('fetch', async () =>
      json(200, {
        metadata: { identifier: 'rel_d', title: 'D', creator: 'Artist', licenseurl: 'https://creativecommons.org/licenses/by/3.0/', collection: ['netlabels'] },
        files: [{ name: '01_one.mp3', source: 'original', format: 'VBR MP3', length: '200' }],
      }),
    );
    const r = await call(discoverHandler, '/api/discover/free-release?id=rel_d');
    expect(r.status).toBe(200);
    expect(r.body.data.tracks[0]).toMatchObject({ id: 'archive:rel_d/01_one.mp3', playbackType: 'direct_audio', streamUrl: 'https://archive.org/download/rel_d/01_one.mp3' });
  });

  it('validates ids and reports unknown releases and a busy Archive', async () => {
    const fetch = vi.fn(async () => json(200, {}));
    vi.stubGlobal('fetch', fetch);
    expect((await call(discoverHandler, '/api/discover/free-release?id=../x')).status).toBe(400);
    expect((await call(discoverHandler, '/api/discover/free-search?q=')).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    expect((await call(discoverHandler, '/api/discover/free-release?id=nothing_here')).status).toBe(404);
    vi.stubGlobal('fetch', async () => json(429, {}));
    const busy = await call(discoverHandler, '/api/discover/free-search?q=busy%20unique4');
    expect(busy.status).toBe(503);
    expect(busy.body.error.code).toBe('rate_limited');
  });
});

describe('/api/health/providers', () => {
  it('reports status and latency, never keys or upstream URLs', async () => {
    const urls = [];
    const fetchImpl = async (url) => {
      urls.push(String(url));
      if (String(url).includes('googleapis')) return json(403, { error: { errors: [{ reason: 'quotaExceeded' }] } });
      if (String(url).includes('/rss/')) return json(200, { feed: { entry: [] } });
      if (String(url).includes('archive.org')) return json(429, {});
      return json(200, { results: [], headers: { status: 'success' } });
    };
    const r = await checkProviders({ env: { YOUTUBE_API_KEY: 'test-key' }, fetchImpl });
    expect(r.configured).toEqual({ youtube: true, jamendo: false });
    expect(r.providers.map((p) => [p.id, p.status])).toEqual([
      ['itunes', 'up'],
      ['wikipedia', 'up'],
      ['itunes-charts', 'up'],
      ['archive', 'degraded'],
      ['youtube', 'degraded'],
    ]);
    expect(r.providers.find((p) => p.id === 'archive').message).toBe('HTTP 429');
    expect(r.providers.find((p) => p.id === 'youtube').message).toBe('Daily quota used up');
    expect(JSON.stringify(r)).not.toContain('test-key');
    expect(JSON.stringify(r)).not.toContain('googleapis');
  });

  it('runs the real checks at most once per five minutes per instance', async () => {
    const fetch = vi.fn(async () => json(200, { results: [] }));
    vi.stubGlobal('fetch', fetch);
    const first = await call(healthHandler, '/api/health/providers');
    const calls = fetch.mock.calls.length;
    const second = await call(healthHandler, '/api/health/providers');
    expect(first.status).toBe(200);
    expect(second.body.data.checkedAt).toBe(first.body.data.checkedAt);
    expect(fetch.mock.calls.length).toBe(calls);
    expect(first.headers['cache-control']).toMatch(/s-maxage=300/);
  });
});
