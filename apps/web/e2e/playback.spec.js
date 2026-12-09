import { expect, test } from '@playwright/test';
import { isExpectedVideoLookupMiss, noAuthorisedSource } from './helpers.js';

/**
 * Hybrid playback end to end.
 *
 * Live tests use a REAL public video from the artist's official channel, looked up through
 * SK's /api/youtube/oembed function and played in YouTube's official IFrame player. They need
 * internet access to youtube.com (set SK_E2E_OFFLINE=1 to skip them).
 *
 * "Unavailable" tests simulate a deployment with no authorised source by answering
 * /api/providers and the curated-video lookups; no audio is faked anywhere.
 */
const OFFICIAL_VIDEO = { id: 'dQw4w9WgXcQ', title: /^Play Rick Astley - Never Gonna Give You Up/ };
const linkSearch = (id) => `/search?q=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
const live = !process.env.SK_E2E_OFFLINE;

/** Errors from SK's own page; messages from inside YouTube's iframe are YouTube's, not ours. */
function trackOwnErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const url = msg.location()?.url ?? '';
    if (isExpectedVideoLookupMiss(msg)) return;
    if (!url || url.startsWith('http://localhost')) errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

const providersNotConfigured = (page) => noAuthorisedSource(page, { allowIds: [OFFICIAL_VIDEO.id, 'xxxxxxxxxxx'] });

const ytState = (page) => page.locator('.sk-yt-stage__frame').getAttribute('data-yt-state');

async function playOfficialVideo(page) {
  await page.goto(linkSearch(OFFICIAL_VIDEO.id));
  await expect(page.getByRole('heading', { name: 'From your link' })).toBeVisible();
  await page.getByRole('button', { name: OFFICIAL_VIDEO.title }).click();
  const stage = page.getByTestId('youtube-stage');
  await expect(stage).toBeVisible();
  const iframe = stage.locator('iframe');
  await expect(iframe).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\//, { timeout: 20_000 });
  // YouTube itself reports PLAYING (1). Ads, if YouTube shows any, play first.
  await expect.poll(() => ytState(page), { timeout: 60_000, intervals: [500] }).toBe('1');
  // YouTube titles its iframe after the video it is actually playing.
  await expect(iframe).toHaveAttribute('title', /Rick Astley/, { timeout: 20_000 });
  return stage;
}

const positionText = (page) => page.getByRole('region', { name: 'Player' }).locator('.sk-progress__time').first().textContent();

test.describe('official YouTube embedded player (live)', () => {
  test.skip(!live, 'needs internet access to youtube.com');
  test.setTimeout(120_000);

  test('a catalogue song plays its verified official upload with no YouTube API key', async ({ page }) => {
    const errors = trackOwnErrors(page);
    // No search key on the server: only the curated, re-verified official upload can play.
    await page.route('**/api/providers', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false } } }) }),
    );
    let searched = false;
    await page.route('**/api/youtube/search?*', (route) => {
      searched = true;
      return route.abort();
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/search?q=mere%20sapno%20ki%20rani');
    await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Mere Sapno Ki Rani/ }).first().click();
    const stage = page.getByTestId('youtube-stage');
    await expect(stage).toBeVisible();
    await expect.poll(() => ytState(page), { timeout: 60_000, intervals: [500] }).toBe('1');
    // The embed is the official Kishore Kumar recording, and the dock says where it comes from.
    await expect(stage.locator('iframe')).toHaveAttribute('title', /Mere Sapnon Ki Rani/i, { timeout: 20_000 });
    const dock = page.getByRole('region', { name: 'Player' });
    await expect(dock.getByText('This song can’t be played right now')).toHaveCount(0);
    expect(searched).toBe(false);
    expect(errors).toEqual([]);
  });

  test('plays a real official upload in the visible embed and is controlled by SK', async ({ page }) => {
    const errors = trackOwnErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    const stage = await playOfficialVideo(page);
    const dock = page.getByRole('region', { name: 'Player' });

    // YouTube songs carry no badge in the player (only the track details say where they play from).
    await expect(dock.locator('.sk-source-badge:visible')).toHaveCount(0);
    // The embed stays inline: no fullscreen, plays inline on phones, no related videos from others.
    const iframe = stage.locator('iframe');
    await expect(iframe).not.toHaveAttribute('allowfullscreen', /.*/);
    const src = await iframe.getAttribute('src');
    for (const param of ['playsinline=1', 'fs=0', 'rel=0']) expect(src).toContain(param);
    const box = await iframe.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(200);
    expect(box.height).toBeGreaterThanOrEqual(200);

    // Real playback: the position reported by YouTube advances.
    await expect.poll(() => positionText(page), { timeout: 20_000 }).not.toBe('0:00');

    // SK's pause reaches YouTube's player.
    await dock.getByRole('button', { name: 'Pause' }).first().click();
    await expect.poll(() => ytState(page), { timeout: 10_000 }).toBe('2');
    const paused = await positionText(page);
    await page.waitForTimeout(1500);
    expect(await positionText(page)).toBe(paused);

    // Keyboard: Space resumes.
    await page.locator('h1').click();
    await page.keyboard.press('Space');
    await expect.poll(() => ytState(page), { timeout: 15_000 }).toBe('1');

    // Now Playing: the same player moves into the 16:9 area above the controls (it is not recreated).
    const iframeId = await stage.locator('iframe').getAttribute('id');
    await dock.getByRole('button', { name: 'Open Now Playing', exact: true }).click();
    const slot = page.getByTestId('np-video-slot');
    await expect(slot).toBeVisible();
    await expect(stage).toHaveClass(/is-in-slot/);
    await expect.poll(async () => {
      const [a, b] = [await slot.boundingBox(), await stage.boundingBox()];
      return Boolean(a && b) && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
      // The sheet animates in; under parallel load the last re-measure can take a while.
    }, { timeout: 15_000 }).toBe(true);
    expect(await stage.locator('iframe').getAttribute('id')).toBe(iframeId);
    await expect(page.getByRole('dialog').getByLabel('Song details')).toContainText('Playing from YouTube');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // Back to a visible floating card; it can't be closed while playing (never plays hidden).
    await expect(stage).toHaveClass(/is-floating/);
    await expect(stage.getByRole('button', { name: 'Close the video' })).toHaveCount(0);
    await dock.getByRole('button', { name: 'Pause' }).first().click();
    await expect.poll(() => ytState(page), { timeout: 10_000 }).toBe('2');
    await stage.getByRole('button', { name: 'Close the video' }).click();
    await expect(stage).toBeHidden();
    await expect.poll(() => ytState(page), { timeout: 10_000 }).not.toBe('1');
    expect(errors).toEqual([]);
  });

  test('switching to another song stops YouTube; no overlapping audio', async ({ page }) => {
    await providersNotConfigured(page);
    await playOfficialVideo(page);
    // In the same page session, pick a catalogue song (client-side navigation, player stays alive).
    const search = page.getByRole('combobox', { name: 'Search songs, singers, films, moods' }).first();
    await search.fill('lag ja gale');
    await search.press('Enter');
    await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play / }).first().click();
    const dock = page.getByRole('region', { name: 'Player' });
    // No source anywhere: a few songs are stepped over, then SK stops and says so.
    await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('youtube-stage')).toBeHidden();
    await expect.poll(() => ytState(page), { timeout: 10_000 }).not.toBe('1');
    // Exactly one YouTube iframe ever exists, and no <audio>/<video> of SK's own is playing.
    expect(await page.locator('iframe').count()).toBeLessThanOrEqual(1);
    const ownMediaPlaying = await page.evaluate(() => [...document.querySelectorAll('audio,video')].some((m) => !m.paused));
    expect(ownMediaPlaying).toBe(false);
  });

  test('mobile 360px: the official player stays visible, ≥ 200×200, above the mini-player', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const stage = await playOfficialVideo(page);
    const frame = await stage.locator('iframe').boundingBox();
    expect(frame.width).toBeGreaterThanOrEqual(200);
    expect(frame.height).toBeGreaterThanOrEqual(200);
    const dock = await page.getByRole('region', { name: 'Player' }).boundingBox();
    const stageBox = await stage.boundingBox();
    expect(stageBox.y + stageBox.height).toBeLessThanOrEqual(dock.y + 1);
    expect(stageBox.x).toBeGreaterThanOrEqual(0);
    expect(stageBox.x + stageBox.width).toBeLessThanOrEqual(360);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Mini-player play/pause controls the embed.
    await page.getByRole('region', { name: 'Player' }).getByRole('button', { name: 'Pause' }).click();
    await expect.poll(() => ytState(page), { timeout: 10_000 }).toBe('2');
  });
});

test.describe('no authorised source', () => {
  test.beforeEach(async ({ page }) => providersNotConfigured(page));

  test('when nothing can play, SK stays on the page: an inline message with "Try another version" and "Skip"', async ({ page }) => {
    const errors = trackOwnErrors(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    const popups = [];
    page.on('popup', (p) => popups.push(p));
    await page.goto('/movie/ddlj');
    await page.getByRole('button', { name: /play soundtrack/i }).click();
    const dock = page.getByRole('region', { name: 'Player' });
    await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
    await expect(dock.getByRole('button', { name: 'Play', exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('youtube-stage')).toBeHidden();
    expect(await page.locator('iframe').count()).toBe(0);

    await dock.getByRole('button', { name: 'Open Now Playing', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('This song can’t be played right now')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Try another version' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Skip' })).toBeVisible();
    // Nothing in the player sends the listener to YouTube or anywhere else (licence credits in the
    // side panel may link to their source).
    await expect(sheet.locator('a[target="_blank"]')).toHaveCount(0);
    await expect(dock.locator('a[target="_blank"]')).toHaveCount(0);
    await expect(page.locator('a[href*="youtube.com"]')).toHaveCount(0);
    await expect(sheet.getByText(/YOUTUBE_API_KEY|API key|catalogue/)).toHaveCount(0);
    await page.keyboard.press('Escape');

    await dock.getByRole('button', { name: 'Open queue' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(popups).toHaveLength(0);
    expect(errors).toEqual([]);
  });

  test('next and previous move through the queue without playing anything', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/movie/ddlj');
    await page.getByRole('button', { name: /play soundtrack/i }).click();
    const dock = page.getByRole('region', { name: 'Player' });
    // Settled: the skipped-over songs end on a paused song with the inline message.
    await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
    const title = dock.locator('.sk-dock__title');
    const first = await title.textContent();
    // Next moves on (stepping over songs that cannot play).
    await dock.getByRole('button', { name: 'Next' }).first().click();
    await expect(title).not.toHaveText(first);
    await expect(dock.getByText('This song can’t be played right now')).toBeVisible({ timeout: 20_000 });
    const second = await title.textContent();
    // Previous picks the song before: it stays there, with the message, and is never skipped over.
    await dock.getByRole('button', { name: 'Previous' }).click();
    await expect(title).not.toHaveText(second);
    const picked = await title.textContent();
    await expect(dock.getByText('This song can’t be played right now')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(title).toHaveText(picked);
    const ownMediaPlaying = await page.evaluate(() => [...document.querySelectorAll('audio,video')].some((m) => !m.paused));
    expect(ownMediaPlaying).toBe(false);
  });

  test('a link to a video that does not exist is reported, not substituted', async ({ page }) => {
    test.skip(!live, 'needs internet access to youtube.com');
    await page.goto(linkSearch('xxxxxxxxxxx'));
    await expect(page.getByRole('region', { name: 'From your link' })).toContainText('This video can’t be played here.');
    expect(await page.locator('iframe').count()).toBe(0);
  });
});
