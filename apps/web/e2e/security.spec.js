import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

// Use the exact Content-Security-Policy that vercel.json ships, so the test fails if the app ever needs more.
const vercel = JSON.parse(readFileSync(fileURLToPath(new URL('../../../vercel.json', import.meta.url)), 'utf8'));
const CSP = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value.replace('upgrade-insecure-requests', '');

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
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

test('nothing is sent to a server: no network requests leave the origin', async ({ page }) => {
  const external = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://localhost:4173')) external.push(req.url());
  });
  await page.goto('/');
  await page.goto('/search?q=lag%20ja%20gale');
  await page.goto('/login');
  await page.getByLabel(/^email$/i).fill('listener@example.com');
  await page.getByLabel(/^password$/i).fill('not-a-real-password-123');
  await page.getByRole('button', { name: /check and continue/i }).click();
  await expect(page.getByText(/you were not signed in/i)).toBeVisible();
  expect(external).toEqual([]);
  const stored = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(stored).not.toContain('not-a-real-password-123');
});
