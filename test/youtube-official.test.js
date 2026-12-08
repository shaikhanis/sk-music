import { afterEach, describe, expect, it, vi } from 'vitest';
import officialHandler, { findOfficialCandidates } from '../api/youtube/official.js';

// Wikidata and YouTube oEmbed answers are recorded shapes (mocked): no network, no key.
const json = (status, body) => ({ status, json: async () => body, headers: new Headers({ 'content-type': 'application/json' }) });

function call(url) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader: (k, v) => {
        headers[k.toLowerCase()] = v;
      },
      end: (body) => resolve({ status: res.statusCode, headers, body: JSON.parse(body) }),
    };
    officialHandler({ method: 'GET', url, headers: { 'x-forwarded-for': '10.0.0.9' }, socket: {} }, res);
  });
}

function fakeWeb({ oembed = {}, entities } = {}) {
  const seen = [];
  vi.stubGlobal('fetch', async (url) => {
    const u = new URL(url);
    seen.push(u);
    if (u.hostname === 'www.wikidata.org' && u.searchParams.get('action') === 'wbsearchentities') {
      return json(200, { search: [{ id: 'Q1' }, { id: 'Q2' }, { id: 'bad' }] });
    }
    if (u.hostname === 'www.wikidata.org') {
      return json(200, {
        entities: entities ?? {
          Q1: { labels: { en: { value: 'Munni Badnaam Hui' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'Munni000001' } } }, { rank: 'deprecated', mainsnak: { datavalue: { value: 'Old00000001' } } }] } },
          Q2: { labels: { en: { value: 'Dabangg' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'Film0000001' } } }] } },
        },
      });
    }
    if (u.hostname === 'www.youtube.com') {
      const id = new URL(u.searchParams.get('url')).searchParams.get('v');
      return oembed[id] ? json(200, oembed[id]) : json(401, {});
    }
    return json(404, {});
  });
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

describe('/api/youtube/official (mocked Wikidata and oEmbed)', () => {
  it('returns embeddable videos that Wikidata records for this exact title', async () => {
    const seen = fakeWeb({ oembed: { Munni000001: { title: 'Munni Badnaam Hui Full Song | Dabangg', author_name: 'T-Series' } } });
    const r = await call('/api/youtube/official?title=Munni%20Badnaam%20Hui');
    expect(r.status).toBe(200);
    expect(r.body.data.map((t) => [t.providerTrackId, t.sourceMeta.channelTitle])).toEqual([['Munni000001', 'T-Series']]);
    // The film's item ("Dabangg") and deprecated statements are not used.
    expect(seen.filter((u) => u.hostname === 'www.youtube.com')).toHaveLength(1);
    expect(seen.every((u) => ['www.wikidata.org', 'www.youtube.com'].includes(u.hostname))).toBe(true);
    expect(r.headers['cache-control']).toMatch(/s-maxage=86400/);
  });

  it('drops videos that are private, removed or not embeddable', async () => {
    // A video id oEmbed refuses (401: private, removed or not embeddable), not cached by another test.
    fakeWeb({ entities: { Q1: { labels: { en: { value: 'Munni Badnaam Hui' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'Gone0000001' } } }] } } } });
    expect(await findOfficialCandidates('Munni Badnaam Hui unique2')).toEqual([]);
  });

  it('validates the title and reports a busy Wikidata', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect((await call('/api/youtube/official?title=')).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', async () => json(429, {}));
    const busy = await call('/api/youtube/official?title=busy%20unique3');
    expect(busy.status).toBe(503);
    expect(busy.body.error.code).toBe('rate_limited');
  });
});
