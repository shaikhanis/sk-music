import { expect, test } from '@playwright/test';

/**
 * Installable web app: manifest, icons and service worker, against the production build.
 * Offline here means Playwright's simulated offline mode in desktop Chrome, not a real phone.
 */
test.use({ serviceWorkers: 'allow' });

test('the manifest makes SK installable', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: 'SK Music', start_url: '/', scope: '/', display: 'standalone' });
  const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
  for (const icon of manifest.icons) {
    const img = await request.get(icon.src);
    expect(img.ok(), icon.src).toBe(true);
  }
});

test('after one visit the app shell opens offline, and says music needs a connection', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // The worker takes control and stores the files this visit loaded.
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 15_000 }).toBe(true);
  await page.reload();
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length), { timeout: 15_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1500); // let the worker finish caching the shell's files

  await context.setOffline(true);
  await page.goto('/library');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /you’re offline/i })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: /you’re offline/i })).toHaveCount(0);
});

test('the service worker never stores API answers or music', async ({ page }) => {
  await page.goto('/search?q=kesariya');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker?.controller)), { timeout: 15_000 }).toBe(true);
  await page.reload();
  await page.waitForTimeout(1500);
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys()) for (const req of await (await caches.open(key)).keys()) urls.push(new URL(req.url).pathname);
    return urls;
  });
  expect(cached.length).toBeGreaterThan(0);
  expect(cached.filter((u) => u.startsWith('/api/'))).toEqual([]);
  expect(cached.every((u) => u === '/' || u.startsWith('/assets/') || u.startsWith('/icons/') || u === '/favicon.svg' || u === '/manifest.webmanifest')).toBe(true);
});
