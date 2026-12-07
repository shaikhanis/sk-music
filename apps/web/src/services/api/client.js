/**
 * Client for the SK API (/api/v1).
 * - The access token lives only in memory (never localStorage), so a page script injected by
 *   another site cannot read it from storage.
 * - The refresh token is an httpOnly, SameSite=Strict cookie that JavaScript cannot read.
 * - A 401 triggers one shared refresh, then the request is retried once.
 */
const BASE = '/api/v1';
let accessToken = null;
let refreshing = null;
let onSignedOut = () => {};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const setAccessToken = (token) => {
  accessToken = token;
};
export const hasAccessToken = () => Boolean(accessToken);
export const onSessionEnded = (fn) => {
  onSignedOut = fn;
};

async function parse(res) {
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new ApiError(res.status === 404 ? 503 : res.status, 'api_unavailable', 'The SK server is not available in this build.');
  const body = await res.json();
  if (!body.ok) throw new ApiError(res.status, body.error?.code ?? 'error', body.error?.message ?? 'Something went wrong.', body.error?.details);
  return body.data;
}

async function raw(path, { method = 'GET', body, token = accessToken, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', signal: signal ?? AbortSignal.timeout(15_000) });
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach SK. Check your connection.');
  }
  return parse(res);
}

/** Exchanges the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession() {
  refreshing ??= raw('/auth/refresh', { method: 'POST', token: null })
    .then((data) => {
      accessToken = data.accessToken;
      if (!data.accessToken) throw new ApiError(401, 'no_session', 'Not signed in.');
      return data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api(path, options = {}) {
  try {
    return await raw(path, options);
  } catch (err) {
    if (err.status !== 401 || options.noRetry || !accessToken) throw err;
    try {
      await refreshSession();
    } catch {
      accessToken = null;
      onSignedOut();
      throw err;
    }
    return raw(path, { ...options, token: accessToken, noRetry: true });
  }
}
