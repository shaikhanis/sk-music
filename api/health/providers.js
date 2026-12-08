import { fetchJson, ok, rejectRequest } from '../_lib/http.js';
import { WIKI_HEADERS } from '../_lib/wikipedia.js';

const ARCHIVE_HEADERS = { 'User-Agent': 'SKMusic/1.0 (https://sk-music-plum.vercel.app; music metadata lookups)' };

/**
 * GET /api/health/providers — does each music provider actually answer right now?
 * Unlike /api/providers (which only says whether a key is set), this makes one small real call
 * per provider and reports status and latency. Never returns a key or an upstream URL.
 * YouTube's check costs 1 quota unit (videos.list); it runs only when a key is set.
 */
async function probe(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    return { id: name, status: detail.ok ? 'up' : 'degraded', latencyMs: Date.now() - started, message: detail.message ?? null };
  } catch {
    return { id: name, status: 'down', latencyMs: Date.now() - started, message: 'No answer.' };
  }
}

export async function checkProviders({ env = process.env, fetchImpl } = {}) {
  const checks = [
    probe('itunes', async () => {
      const r = await fetchJson('https://itunes.apple.com/search?term=atif+aslam&entity=song&limit=1&country=IN', { fetchImpl, timeoutMs: 6000 });
      return { ok: r.status === 200 && Array.isArray(r.body?.results), message: r.status === 200 ? null : `HTTP ${r.status}` };
    }),
    probe('wikipedia', async () => {
      const r = await fetchJson('https://en.wikipedia.org/api/rest_v1/page/summary/A._R._Rahman', { fetchImpl, timeoutMs: 6000, headers: WIKI_HEADERS });
      return { ok: r.status === 200, message: r.status === 200 ? null : `HTTP ${r.status}` };
    }),
    probe('itunes-charts', async () => {
      const r = await fetchJson('https://itunes.apple.com/in/rss/topsongs/limit=1/json', { fetchImpl, timeoutMs: 6000 });
      return { ok: r.status === 200 && Boolean(r.body?.feed), message: r.status === 200 ? null : `HTTP ${r.status}` };
    }),
    probe('archive', async () => {
      const r = await fetchJson('https://archive.org/advancedsearch.php?q=collection%3Anetlabels&fl%5B%5D=identifier&rows=1&output=json', { fetchImpl, timeoutMs: 6000, headers: ARCHIVE_HEADERS });
      return { ok: r.status === 200 && Array.isArray(r.body?.response?.docs), message: r.status === 200 ? null : `HTTP ${r.status}` };
    }),
  ];
  if (env.YOUTUBE_API_KEY) {
    checks.push(
      probe('youtube', async () => {
        const url = new URL('https://www.googleapis.com/youtube/v3/videos');
        url.search = new URLSearchParams({ part: 'id', id: 'dQw4w9WgXcQ', key: env.YOUTUBE_API_KEY }).toString();
        const r = await fetchJson(url, { fetchImpl, timeoutMs: 6000 });
        const reason = r.body?.error?.errors?.[0]?.reason;
        return { ok: r.status === 200, message: r.status === 200 ? null : reason === 'quotaExceeded' ? 'Daily quota used up' : `HTTP ${r.status}` };
      }),
    );
  }
  if (env.JAMENDO_CLIENT_ID) {
    checks.push(
      probe('jamendo', async () => {
        const url = new URL('https://api.jamendo.com/v3.0/tracks/');
        url.search = new URLSearchParams({ client_id: env.JAMENDO_CLIENT_ID, format: 'json', limit: '1' }).toString();
        const r = await fetchJson(url, { fetchImpl, timeoutMs: 6000 });
        return { ok: r.status === 200 && r.body?.headers?.status === 'success', message: r.status === 200 ? null : `HTTP ${r.status}` };
      }),
    );
  }
  const results = await Promise.all(checks);
  const configured = { youtube: Boolean(env.YOUTUBE_API_KEY), jamendo: Boolean(env.JAMENDO_CLIENT_ID) };
  return { checkedAt: new Date().toISOString(), configured, providers: results };
}

// One real check per instance every five minutes at most (the CDN caches it for the same time),
// so this public endpoint cannot be used to spend the YouTube quota.
const TTL_MS = 5 * 60_000;
let last = null;

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  if (!last || Date.now() - last.at > TTL_MS) last = { at: Date.now(), data: checkProviders() };
  const data = await last.data;
  return ok(res, data, { cacheSeconds: 300 });
}
