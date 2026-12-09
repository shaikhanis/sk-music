import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { normalizeArchiveItem, normalizeArchiveTracks } from '../../../packages/music-engine/src/providers/archive.js';
import { trackErrors } from './helpers.js';

/**
 * Free full-length music (Internet Archive netlabels), with archive.org's answers recorded and
 * its audio replaced by a silent WAV (mocked: no network). Shows the release, its licence, and
 * plays a song through SK's own player.
 */
const LICENSE = 'https://creativecommons.org/licenses/by-nc-sa/3.0/';
const RELEASE = normalizeArchiveTracks({
  metadata: { identifier: 'test_netlabel_rel', title: 'Monsoon Tapes', creator: 'Test Netlabel Artist', year: '2014', licenseurl: LICENSE, collection: ['netlabels'] },
  files: [
    { name: '01_-_first_rain.mp3', source: 'original', format: 'VBR MP3', length: '183.2', title: 'First Rain' },
    { name: '02_-_chai_break.mp3', source: 'original', format: 'VBR MP3', length: '201.0', title: 'Chai Break' },
  ],
});
const ITEM = normalizeArchiveItem({ identifier: 'test_netlabel_rel', title: 'Monsoon Tapes', creator: 'Test Netlabel Artist', licenseurl: LICENSE, year: '2014' });
const ICON = readFileSync(new URL('../public/icons/icon-192.png', import.meta.url));

function silentWav(seconds = 90, rate = 8000) {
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

const ok = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/discover/free-shelf?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill(ok({ id, title: id, subtitle: '', source: 'archive', items: [ITEM] }));
  });
  await page.route('**/api/discover/free-release?*', (route) => route.fulfill(ok(RELEASE)));
  await page.route('**/api/discover/free-search?*', (route) => route.fulfill(ok({ query: 'monsoon', items: [ITEM], total: 1, page: 1 })));
  await page.route('https://archive.org/services/img/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: ICON }));
  await page.route('https://archive.org/download/**', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() }));
});

test('Free Music opens a netlabel release, shows its licence, and plays it in full', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/free');
  await expect(page.getByRole('heading', { level: 1, name: 'Free Music' })).toBeVisible();
  await page.getByRole('link', { name: /Monsoon Tapes/ }).first().click();

  await expect(page.getByRole('heading', { level: 1, name: 'Monsoon Tapes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'CC BY-NC-SA 3.0' })).toHaveAttribute('href', LICENSE);
  await expect(page.getByRole('link', { name: 'Internet Archive' })).toHaveAttribute('href', 'https://archive.org/details/test_netlabel_rel');
  await expect(page.getByText('First Rain')).toBeVisible();
  await expect(page.getByText('Chai Break')).toBeVisible();

  // SK's audio element fetches the release's own file (the player keeps it off the page).
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.getByRole('main').getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => requested.some((u) => u.startsWith('https://archive.org/download/test_netlabel_rel/01_-_first_rain.mp3'))).toBe(true);
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByRole('button', { name: 'Open Now Playing: First Rain' })).toBeVisible();
  await expect(dock.getByRole('button', { name: 'Pause' }).filter({ visible: true }).first()).toBeVisible();
  await expect(dock.getByText('This song can’t be played right now')).toHaveCount(0);
  // Free songs are tagged "Ad-free" and play without the YouTube player.
  await expect(dock.locator('.sk-source-badge').filter({ visible: true }).first()).toHaveText('Ad-free');
  await expect(page.getByTestId('youtube-stage')).toBeHidden();
  const panel = page.getByRole('complementary', { name: 'Now playing' });
  await expect(panel.getByLabel('Song details')).toContainText('Free full song');
  await expect(panel.getByLabel('Song details').getByRole('link', { name: 'CC BY-NC-SA 3.0' })).toHaveAttribute('href', LICENSE);
  expect(errors).toEqual([]);
});

test('search lists free, ad-free releases with the other results', async ({ page }) => {
  await page.goto('/search?q=monsoon');
  // Free results load when the listener scrolls near them (saves Archive requests).
  const section = page.getByRole('region', { name: 'Free & Ad-free' });
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(section.getByRole('link', { name: /Monsoon Tapes/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});

test('the Free & Ad-free filter shows only free songs and releases', async ({ page }) => {
  await page.goto('/search?q=monsoon');
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Free & Ad-free' }).click();
  await expect(page.getByRole('region', { name: 'Free & Ad-free' }).getByRole('link', { name: /Monsoon Tapes/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Songs' })).toHaveCount(0);
});

test('the Indian page shows the top-songs chart without provider labels', async ({ page }) => {
  await page.route('**/api/discover/shelf?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill(ok({ id, title: id, subtitle: '', source: id.startsWith('top-') ? 'chart' : 'editorial', songs: [] }));
  });
  await page.goto('/music/indian');
  await expect(page.getByRole('heading', { level: 1, name: /indian music/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Top songs in India' })).toBeVisible();
  await expect(page.getByText(/iTunes|Apple/)).toHaveCount(0);
});
