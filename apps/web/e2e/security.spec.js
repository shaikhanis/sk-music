import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

// Use the exact Content-Security-Policy that vercel.json ships, so the test fails if the app ever needs more.
const vercel = JSON.parse(readFileSync(fileURLToPath(new URL('../../../vercel.json', import.meta.url)), 'utf8'));
const CSP = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value.replace('upgrade-insecure-requests', '');

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    // SK's headers apply to SK's own pages only (not to YouTube's iframe document).
    if (route.request().resourceType() !== 'document' || !route.request().url().startsWith('http://localhost:4173')) return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
});

for (const path of ['/', '/movie/ddlj', '/assistant', '/settings']) {
  test(`${path} runs under the production CSP without violations`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    // Exercise generated artwork, fonts and the audio graph.
    if (path === '/movie/ddlj') await page.getByRole('button', { name: /play soundtrack/i }).click();
    await page.waitForTimeout(300);
    expect(errors.filter((e) => /content security policy|refused to/i.test(e))).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('the official YouTube embed plays under the production CSP', async ({ page }) => {
  test.skip(Boolean(process.env.SK_E2E_OFFLINE), 'needs internet access to youtube.com');
  test.setTimeout(90_000);
  const violations = [];
  page.on('console', (msg) => {
    const own = (msg.location()?.url ?? 'http://localhost').startsWith('http://localhost');
    if (own && msg.type() === 'error') violations.push(msg.text());
  });
  page.on('pageerror', (err) => violations.push(err.message));
  await page.goto(`/search?q=${encodeURIComponent('https://youtu.be/dQw4w9WgXcQ')}`);
  await page.getByRole('button', { name: /^Play Rick Astley/ }).click();
  await expect.poll(() => page.locator('.sk-yt-stage__frame').getAttribute('data-yt-state'), { timeout: 60_000, intervals: [500] }).toBe('1');
  expect(violations).toEqual([]);
});

// Cover art (Apple) and artist photos (Wikimedia Commons) load from those CDNs as plain images,
// without cookies or a Referer, so search terms in SK's URLs never reach them.
const ARTWORK_HOST = /^https:\/\/([a-z0-9-]+\.)*(mzstatic\.com|wikimedia\.org)\//;

test('nothing but artwork leaves the origin unless the listener asks for a recording, and passwords are never stored', async ({ page }) => {
  const external = [];
  const artwork = [];
  page.on('request', (req) => {
    if (req.url().startsWith('http://localhost:4173')) return;
    if (ARTWORK_HOST.test(req.url()) && req.resourceType() === 'image') artwork.push(req);
    else external.push(req.url());
  });
  await page.goto('/');
  await page.goto('/search?q=lag%20ja%20gale');
  await page.goto('/login');
  await page.getByLabel(/^email$/i).fill('listener@example.com');
  await page.getByLabel(/^password$/i).fill('not-a-real-password-123');
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByRole('alert')).toContainText(/incorrect/i);
  expect(external).toEqual([]);
  for (const req of artwork) {
    const headers = await req.allHeaders();
    expect(headers.referer, req.url()).toBeUndefined();
    expect(headers.cookie, req.url()).toBeUndefined();
  }
  const stored = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(stored).not.toContain('not-a-real-password-123');
});
