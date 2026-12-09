import { expect, test } from '@playwright/test';
import { normalizeAudiusTrack } from '../../../packages/music-engine/src/providers/audius.js';
import { normalizeYouTubeVideo } from '../../../packages/music-engine/src/providers/youtube.js';
import { noAuthorisedSource, trackErrors } from './helpers.js';

/**
 * The resolver's tiers end to end, with SK's own /api answers recorded (mocked):
 *  - a song no catalogue knows → found on YouTube → plays in THIS page's official player
 *    (no new tab, no redirect), with no badge in the player;
 *  - a free full-length source → labelled "Ad-free";
 *  - YouTube search not set up → a plain-language reply, nothing else plays.
 * The YouTube player itself is YouTube's real embed (an official upload already used by SK).
 */
const OFFICIAL_ID = 'fsiPzT50ZiM'; // curated official upload (see officialVideos.js)
const YT_TRACK = normalizeYouTubeVideo({
  id: OFFICIAL_ID,
  snippet: { title: 'Zqx Test Song (Official Video)', channelTitle: 'T-Series', thumbnails: {} },
  contentDetails: { duration: 'PT4M22S' },
  status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
});
/** A silent WAV standing in for the free audio file (no network). */
function silentWav(seconds = 20, rate = 8000) {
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
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function nothingInAppleCatalogue(page) {
  await page.route('**/api/discover/search?*', (route) => route.fulfill(json({ ok: true, data: { songs: [], artists: [], albums: [] } })));
}

async function askSk(page, text) {
  await page.goto('/assistant');
  const box = page.getByPlaceholder(/say it the way you would say it/i);
  await box.fill(text);
  await box.press('Enter');
}

test('a voice-style request for an unknown song plays from YouTube in the same page', async ({ page, context }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await nothingInAppleCatalogue(page);
  await page.route('**/api/providers', (route) => route.fulfill(json({ ok: true, data: { youtube: { search: true, resolve: true, official: true, embed: true, links: true }, jamendo: { search: false }, audius: { search: false } } })));
  let asked = null;
  await page.route('**/api/youtube/resolve?*', (route) => {
    asked = new URL(route.request().url()).searchParams.get('q');
    return route.fulfill(json({ ok: true, data: { query: 'zqx test song', videoId: OFFICIAL_ID, alternates: [], title: YT_TRACK.title, channel: 'T-Series', resolvedAt: new Date().toISOString(), tracks: [YT_TRACK] } }));
  });

  await askSk(page, 'Zqx Test Song chalao');
  await expect(page.locator('.sk-convo__msg.is-sk').last()).toContainText(/youtube/i);
  expect(asked).toMatch(/zqx test song/i);

  const stage = page.getByTestId('youtube-stage');
  await expect(stage).toBeVisible();
  // One reused official embed; the video is loaded through the IFrame API (not in the URL).
  await expect(stage.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//);
  await expect(stage.locator('iframe')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Player' })).toContainText('Zqx Test Song');
  const dock = page.getByRole('region', { name: 'Player' });
  await expect(dock.locator('.sk-source-badge:visible')).toHaveCount(0);
  const frame = await stage.locator('iframe').boundingBox();
  expect(frame.width).toBeGreaterThanOrEqual(200);
  expect(frame.height).toBeGreaterThanOrEqual(200);

  // Same page: no new tab, no redirect away from SK.
  expect(context.pages()).toHaveLength(1);
  expect(new URL(page.url()).pathname).toBe('/assistant');
  expect(errors.filter((e) => !/youtube|ytimg|doubleclick|google/i.test(e))).toEqual([]);
});

test('a free full-length source is labelled "Ad-free"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await noAuthorisedSource(page);
  // Later routes win: Audius (no key) is the only provider here.
  await page.route('**/api/providers', (route) => route.fulfill(json({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false }, audius: { search: true } } })));
  const free = normalizeAudiusTrack({ id: 'E2eFree1', title: 'Lag Ja Gale', user: { name: 'Lata Mangeshkar', handle: 'lata', is_verified: true }, is_streamable: true, permalink: '/lata/lag-ja-gale' });
  await page.route('**/api/audius/search?*', (route) => route.fulfill(json({ ok: true, data: [free] })));
  const wav = silentWav();
  await page.route('https://api.audius.co/**', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));

  await page.goto(`/search?q=${encodeURIComponent('Lag Ja Gale')}`);
  await page.getByRole('button', { name: 'Play Lag Ja Gale', exact: true }).first().click();
  const dock = page.getByRole('region', { name: 'Player' });
  await expect(dock.locator('.sk-source-badge:visible').first()).toHaveText('Ad-free');
  await expect(page.getByTestId('youtube-stage')).toBeHidden();
});

test('when YouTube search is not set up, SK says so plainly and plays nothing else', async ({ page, context }) => {
  await nothingInAppleCatalogue(page);
  await page.route('**/api/providers', (route) => route.fulfill(json({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false } } })));
  await page.route('**/api/youtube/resolve?*', (route) =>
    route.fulfill(json({ ok: false, error: { code: 'provider_not_configured', message: 'Finding songs on YouTube needs YOUTUBE_API_KEY on the server (free).' } }, 503)),
  );
  await askSk(page, 'Zqx Test Song chalao');
  const reply = page.locator('.sk-convo__msg.is-sk').last();
  await expect(reply).toContainText('I couldn’t find a full version of that song right now.');
  await expect(reply).not.toContainText(/YOUTUBE_API_KEY|API key|catalogue/);
  await expect(page.getByTestId('youtube-stage')).toBeHidden();
  expect(await page.locator('iframe').count()).toBe(0);
  expect(context.pages()).toHaveLength(1);
});
