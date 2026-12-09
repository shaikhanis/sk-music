/**
 * Collects console errors and uncaught page errors so each test can assert there were none.
 * Messages logged inside YouTube's embedded player (its own iframe) are YouTube's, not SK's.
 * A cover or photo that Apple's or Wikimedia's servers do not deliver (offline, a network filter)
 * is replaced by SK's generated artwork, so its failed load is not an SK error either. CSP
 * violations are reported against SK's page, not these hosts, so they are still caught.
 */
const THIRD_PARTY = /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtube-nocookie\.com|ytimg\.com|google\.com|googlevideo\.com|doubleclick\.net|mzstatic\.com|wikimedia\.org|itunes\.apple\.com)\//;

/**
 * Chrome logs every 4xx response. A curated video that YouTube no longer serves answers 404/422
 * from SK's own /api/youtube/oembed (the app then tries the next source); that line alone
 * is expected. A free music service (Audius, Internet Archive) that is down or blocked on the
 * test network answers 504 through SK's proxy; SK then skips it for ten minutes and plays from
 * the next source, so that line is not an SK error either. Any other failed request still counts.
 */
const FREE_PROVIDER_SEARCH = /\/api\/(audius\/search|jamendo\/search|discover\/free-(search|release))/;
export function isExpectedVideoLookupMiss(msg) {
  const text = msg.text();
  const url = msg.location()?.url ?? '';
  if (/Failed to load resource: the server responded with a status of 4(04|22)/.test(text) && /\/api\/youtube\/oembed\?/.test(url)) return true;
  return /Failed to load resource: the server responded with a status of 50[234]/.test(text) && FREE_PROVIDER_SEARCH.test(url);
}

export function trackErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    if (THIRD_PARTY.test(msg.location()?.url ?? '')) return;
    if (isExpectedVideoLookupMiss(msg)) return;
    errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

export const ROUTES = [
  '/',
  '/search?q=arijit%20sad%20songs',
  '/explore',
  '/explore/decade/1990s',
  '/artists',
  '/artist/kishore-kumar',
  '/movies',
  '/movie/ddlj',
  '/album/divide',
  '/playlist/pl-evening-chai',
  '/playlist/sk-midnight-drive',
  '/mix/mix-discovery',
  '/library',
  '/library/liked',
  '/library/history',
  '/family',
  '/assistant',
  '/mood',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/notifications',
  '/profile',
  '/settings',
  '/settings/account',
  '/settings/audio',
  '/settings/privacy',
  '/shared/bad',
  '/admin',
  '/admin/users',
  '/admin/providers',
  '/admin/catalogue',
  '/no-such-page',
];

/** A unique, reserved-domain address for each test account. */
export const uniqueEmail = (tag = 'listener') => `${tag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@example.com`;
export const TEST_PASSWORD = 'e2e-only-passphrase-42';

/** Opens a page and waits until the signed-in account has been loaded from the API. */
export async function gotoSignedIn(page, path) {
  const loaded = page.waitForResponse((r) => r.url().endsWith('/api/v1/users/me') && r.request().method() === 'GET', { timeout: 30_000 });
  await page.goto(path);
  await loaded;
}

/** Registers through the real form; leaves the page signed in. */
export async function registerViaUi(page, { email = uniqueEmail(), name = 'E2E Listener', password = TEST_PASSWORD, next = '/library' } = {}) {
  await page.goto(`/register?next=${encodeURIComponent(next)}`);
  await page.getByLabel(/^display name$/i).fill(name);
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByLabel(/^confirm password$/i).fill(password);
  await page.getByLabel(/i agree/i).check();
  await page.getByRole('button', { name: /^create account$/i }).click();
  await page.waitForURL((url) => url.pathname === next);
  return { email, password, name };
}

export async function signInViaUi(page, { email, password = TEST_PASSWORD, next = '/library' }) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL((url) => url.pathname === next);
}

/**
 * Simulates a deployment with no authorised source for catalogue songs: no provider search
 * (no API keys) and the curated official uploads unavailable (as if removed from YouTube).
 * Links the listener pastes (`allowIds`) are still looked up for real.
 * No free full-length source either (Audius and Internet Archive answer nothing).
 * 30-second previews are switched off (Settings › Audio) unless `previews` is true, so these tests
 * see the "This song can’t be played right now" path; with `previews: true` the preview plays as
 * the last resort, labelled "Preview" (discovery.spec.js).
 * The keyless official-video lookup (Wikidata + oEmbed) finds nothing here.
 */
export async function noAuthorisedSource(page, { allowIds = [], previews = false } = {}) {
  await page.addInitScript((wantPreviews) => {
    const KEY = 'sk-music-universe/v1';
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') ?? {};
    if (window.sessionStorage.getItem('sk-e2e-seeded')) return; // first load only: later changes in the test stay
    window.sessionStorage.setItem('sk-e2e-seeded', '1');
    const patch = { allowPreviews: Boolean(wantPreviews) };
    window.localStorage.setItem(KEY, JSON.stringify({ ...saved, settings: { ...saved.settings, ...patch } }));
  }, previews);
  await noFreeSource(page);
  await page.route('**/api/youtube/official?*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [] }) }));
  await page.route('**/api/providers', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false }, audius: { search: false } } }) }),
  );
  await page.route('**/api/youtube/oembed?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    if (allowIds.includes(id)) return route.fallback();
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'not_found', message: 'This video is private, removed or does not exist.' } }) });
  });
}

/** Free full-length services (Audius, Internet Archive) find nothing: songs go on to YouTube. */
export async function noFreeSource(page) {
  const empty = (data) => (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
  await page.route('**/api/audius/search?*', empty([]));
  await page.route('**/api/jamendo/search?*', empty([]));
  await page.route('**/api/discover/free-search?*', empty({ items: [], total: 0 }));
}

/** Silence as a WAV file, standing in for a free song's audio (no network). */
export function silentWav(seconds = 20, rate = 8000) {
  const samples = seconds * rate;
  const buf = Buffer.alloc(44 + samples);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples, 40);
  buf.fill(128, 44);
  return buf;
}
