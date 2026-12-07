import { expect, test } from '@playwright/test';
import { trackErrors } from './helpers.js';

test('play a song, control it from the dock, keyboard and full-screen player', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/movie/ddlj');
  await page.getByRole('button', { name: /play soundtrack/i }).click();

  const dock = page.getByRole('region', { name: 'Player' });
  await expect(dock.getByRole('button', { name: 'Pause' }).first()).toBeVisible();

  // Space toggles playback when focus is not on a control.
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(dock.getByRole('button', { name: 'Play' }).first()).toBeVisible();

  await dock.getByRole('button', { name: 'Open full-screen player', exact: true }).click();
  const fs = page.getByRole('dialog');
  await expect(fs).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(fs).toBeHidden();

  await dock.getByRole('button', { name: 'Open queue' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the assistant understands Hinglish and plays music', async ({ page }) => {
  await page.goto('/assistant');
  const input = page.locator('#sk-assistant-input');
  await input.fill('arijit ke sad songs chalao');
  await input.press('Enter');
  await expect(page.getByRole('region', { name: 'Player' }).getByRole('button', { name: 'Pause' }).first()).toBeVisible();
});

test('search understands natural language', async ({ page }) => {
  await page.goto('/search?q=old%20kishore%20kumar%20hits');
  await expect(page.getByText(/SK understood/i)).toBeVisible();
  await expect(page.getByText('Kishore Kumar').first()).toBeVisible();
});
