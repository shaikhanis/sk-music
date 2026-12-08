/**
 * Shared helpers for SK's serverless functions (Vercel `api/`, also mounted by the Vite dev
 * and preview servers). Handlers use plain Node req/res so they run in both places.
 *
 * Security: credentials come from process.env only and never appear in responses or logs;
 * every input is validated; upstream calls time out; responses are cached to protect quota.
 */
const MAX_QUERY = 120;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 60;
const hits = new Map();

export function send(res, status, body, { cacheSeconds = 0 } = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheSeconds > 0 ? `public, max-age=300, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 7}` : 'no-store');
  res.end(JSON.stringify(body));
}

export const ok = (res, data, opts) => send(res, 200, { ok: true, data }, opts);
export const fail = (res, status, code, message) => send(res, status, { ok: false, error: { code, message } });

export function queryOf(req) {
  return new URL(req.url ?? '/', 'http://localhost').searchParams;
}

/** Trimmed, control-character-free search text, or null when unusable. */
export function cleanQuery(value) {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const q = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return q.length >= 1 && q.length <= MAX_QUERY ? q : null;
}

export function intParam(value, { min, max, fallback }) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * Best-effort per-instance limiter; the platform's own limits and CDN caching sit in front.
 * `bucket` keeps separate counts (for example a much smaller allowance for YouTube searches
 * that spend quota) per client address.
 */
export function rateLimited(req, { bucket = 'all', limit = RATE_LIMIT, windowMs = RATE_WINDOW_MS } = {}) {
  const ip = String(req.headers?.['x-forwarded-for'] ?? req.socket?.remoteAddress ?? 'unknown').split(',')[0].trim();
  const key = `${bucket}|${ip}`;
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now - entry.start > windowMs) {
    hits.set(key, { start: now, count: 1 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

/** Guards shared by every handler. Returns true when the request was already answered. */
export function rejectRequest(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    fail(res, 405, 'method_not_allowed', 'Only GET is supported.');
    return true;
  }
  if (rateLimited(req)) {
    res.setHeader('Retry-After', '60');
    fail(res, 429, 'rate_limited', 'Too many requests. Try again in a minute.');
    return true;
  }
  return false;
}

export class UpstreamError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** GET JSON from a provider with a timeout. Never includes the request URL (which may hold a key) in errors. */
export async function fetchJson(url, { timeoutMs = 8000, fetchImpl = globalThis.fetch, headers = {} } = {}) {
  let response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json', ...headers } });
  } catch (err) {
    throw new UpstreamError(err?.name === 'TimeoutError' ? 'upstream_timeout' : 'upstream_unreachable', 504, 'The music provider did not respond.');
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

/** Tiny TTL cache so repeated searches do not spend provider quota. */
export function createCache({ ttlMs = 6 * 3600_000, max = 300 } = {}) {
  const map = new Map();
  return {
    get(key) {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (Date.now() - hit.at > ttlMs) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value) {
      if (map.size >= max) map.delete(map.keys().next().value);
      map.set(key, { at: Date.now(), value });
    },
  };
}

export function handleError(res, err) {
  if (err instanceof UpstreamError) return fail(res, err.status, err.code, err.message);
  console.error('[api] unexpected error:', err?.name ?? 'Error');
  return fail(res, 500, 'internal_error', 'Something went wrong.');
}
