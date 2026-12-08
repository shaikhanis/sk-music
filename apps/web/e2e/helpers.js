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
 * from SK's own /api/youtube/oembed (the app then shows "Playback unavailable"); that line alone
 * is expected. Any other failed request still counts.
 */
export function isExpectedVideoLookupMiss(msg) {
  return /Failed to load resource: the server responded with a status of 4(04|22)/.test(msg.text()) && /\/api\/youtube\/oembed\?/.test(msg.location()?.url ?? '');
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
 * Apple's 30-second previews are switched off (Settings › Audio) unless `previews` is true, so
 * these tests see the "Playback unavailable" path; discovery.spec.js covers previews. With
 * `previews: true`, previews play without asking (Settings › Audio › "Play those previews without
 * asking"); discovery.spec.js covers the "Play 30-second preview?" offer itself.
 * The keyless official-video lookup (Wikidata + oEmbed) finds nothing here.
 */
export async function noAuthorisedSource(page, { allowIds = [], previews = false } = {}) {
  await page.addInitScript((wantPreviews) => {
    const KEY = 'sk-music-universe/v1';
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') ?? {};
    if (window.sessionStorage.getItem('sk-e2e-seeded')) return; // first load only: later changes in the test stay
    window.sessionStorage.setItem('sk-e2e-seeded', '1');
    const patch = wantPreviews ? { allowPreviews: true, autoPreview: true } : { allowPreviews: false };
    window.localStorage.setItem(KEY, JSON.stringify({ ...saved, settings: { ...saved.settings, ...patch } }));
  }, previews);
  await page.route('**/api/youtube/official?*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [] }) }));
  await page.route('**/api/providers', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false } } }) }),
  );
  await page.route('**/api/youtube/oembed?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    if (allowIds.includes(id)) return route.fallback();
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'not_found', message: 'This video is private, removed or does not exist.' } }) });
  });
}
