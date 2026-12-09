import { expect, test } from '@playwright/test';
import { noAuthorisedSource, trackErrors } from './helpers.js';

// Catalogue songs are metadata only. With no authorised source they show
// "This song can’t be played right now" — the UI still works and nothing is substituted.
const providersNotConfigured = (page) => noAuthorisedSource(page);

test('queue a soundtrack and use the dock, Now Playing sheet and queue', async ({ page }) => {
  const errors = trackErrors(page);
  await providersNotConfigured(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/movie/ddlj');
  await page.getByRole('button', { name: /play soundtrack/i }).click();

  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });

  // Space asks to play again: SK retries the lookup and still refuses to substitute.
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
  await expect(dock.getByRole('button', { name: 'Play', exact: true }).first()).toBeVisible();

  await dock.getByRole('button', { name: 'Open Now Playing', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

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
  await expect(dock.getByRole('button', { name: /^Open Now Playing: / })).toBeVisible();
  await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
});

test('search understands natural language', async ({ page }) => {
  await page.goto('/search?q=old%20kishore%20kumar%20hits');
  await expect(page.getByRole('list', { name: 'Song results' })).toContainText('Kishore Kumar');
});

test('playing one song lines up more songs picked by SK, so the music keeps going', async ({ page }) => {
  const errors = trackErrors(page);
  await providersNotConfigured(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/search?q=tum%20hi%20ho');
  await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Tum Hi Ho/ }).first().click();
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await dock.getByRole('button', { name: 'Open queue' }).click();
  const queue = page.getByRole('dialog', { name: 'Queue' });
  await expect(queue.getByText('Picked by SK')).toHaveCount(0); // the search results come first
  await queue.locator('.sk-queue-item__main').last().click(); // the last song: SK lines up more
  await expect(queue.getByText('Picked by SK')).toHaveCount(10);
  await expect(queue).toContainText('SK keeps playing songs like these');
  // Turned off in Settings › Audio, a new song lines up nothing more.
  await page.keyboard.press('Escape');
  await page.goto('/settings/audio');
  const keepPlaying = page.getByRole('switch', { name: 'Keep playing similar songs' });
  await keepPlaying.click();
  await expect(keepPlaying).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"smartContinue":false')))).toBe(true);
  await page.goto('/search?q=tum%20hi%20ho');
  await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Tum Hi Ho/ }).first().click();
  await dock.getByRole('button', { name: 'Open queue' }).click();
  await queue.locator('.sk-queue-item__main').last().click();
  await expect(queue.locator('.sk-queue-item.is-current')).toBeVisible();
  await expect(queue.getByText('Picked by SK')).toHaveCount(0);
  await expect(queue).toContainText('Music stops when the queue ends');
  expect(errors).toEqual([]);
});
