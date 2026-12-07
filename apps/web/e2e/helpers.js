/** Collects console errors and uncaught page errors so each test can assert there were none. */
export function trackErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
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
