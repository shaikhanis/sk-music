import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

// Catalogue songs are metadata only. With no provider configured they must show
// "Playback unavailable" — the UI still works and nothing is substituted.
async function providersNotConfigured(page) {
  await page.route('**/api/providers', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false } } }) }),
  );
}

test('queue a soundtrack and use the dock, full-screen player and queue', async ({ page }) => {
  const errors = trackErrors(page);
  await providersNotConfigured(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/movie/ddlj');
  await page.getByRole('button', { name: /play soundtrack/i }).click();

  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByText('Playback unavailable')).toBeVisible();

  // Space asks to play again: SK retries the lookup and still refuses to substitute.
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(dock.getByText('Playback unavailable')).toBeVisible();
  await expect(dock.getByRole('button', { name: 'Play', exact: true }).first()).toBeVisible();

  await dock.getByRole('button', { name: 'Open full-screen player', exact: true }).click();
  const fs = page.getByRole('dialog');
  await expect(fs).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fs).toBeHidden();

  await dock.getByRole('button', { name: 'Open queue' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the assistant understands Hinglish and queues music', async ({ page }) => {
  await providersNotConfigured(page);
  await page.goto('/assistant');
  const input = page.locator('#sk-assistant-input');
  await input.fill('arijit ke sad songs chalao');
  await input.press('Enter');
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByRole('button', { name: /^Open full-screen player for / })).toBeVisible();
  await expect(dock.getByText('Playback unavailable')).toBeVisible();
});

test('search understands natural language', async ({ page }) => {
  await page.goto('/search?q=old%20kishore%20kumar%20hits');
  await expect(page.getByText(/SK understood/i)).toBeVisible();
  await expect(page.getByText('Kishore Kumar').first()).toBeVisible();
});
