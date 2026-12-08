import { devices, expect, test } from '@playwright/test';
import { noAuthorisedSource, trackErrors } from './helpers.js';

// A phone: touch, mobile viewport and user agent. Chrome stays the browser (no WebKit in this suite).
const { defaultBrowserType: _ignored, ...pixel } = devices['Pixel 7'];
test.use(pixel);

const inViewport = async (page, locator) => {
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  return Boolean(box) && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1;
};

test.describe('phone layout', () => {
  test('Ask SK opens full width with a close button on screen, and closes', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Ask SK AI' }).tap();
    const dialog = page.getByRole('dialog', { name: 'SK AI' });
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole('button', { name: 'Close' });
    expect(await inViewport(page, close)).toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const panel = await dialog.boundingBox();
    expect(panel.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
    await close.tap();
    await expect(dialog).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('the SK AI message box stays above the tab bar', async ({ page }) => {
    await page.goto('/assistant');
    const input = page.locator('#sk-assistant-input');
    await expect(input).toBeVisible();
    await input.scrollIntoViewIfNeeded();
    const tabbar = await page.getByRole('navigation', { name: /primary|tab/i }).last().boundingBox();
    const box = await input.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(tabbar.y + 1);
    await input.fill('play tum hi ho');
    await input.press('Enter');
    await expect(page.getByRole('region', { name: 'Player', exact: true })).toBeVisible();
  });

  test('the full-screen player fits the phone: controls on screen, nothing cut off', async ({ page }) => {
    await noAuthorisedSource(page); // a long "Playback unavailable" line once widened the whole player
    await page.goto('/search?q=tum%20hi%20ho');
    await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Tum Hi Ho/ }).first().tap();
    await page.getByRole('region', { name: 'Player', exact: true }).getByRole('button', { name: /^Open full-screen player for/ }).tap();
    const fs = page.getByRole('dialog');
    await expect(fs.getByRole('heading', { name: 'Tum Hi Ho', exact: true })).toBeVisible();
    await page.waitForTimeout(500); // the slide-in animation
    expect(await fs.locator('.sk-fs').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    for (const name of ['Previous', 'Next', /^(Play|Pause)$/]) {
      expect(await inViewport(page, fs.getByRole('button', { name, exact: typeof name === 'string' }).first()), String(name)).toBe(true);
    }
  });

  test('inner pages have a Back button; a deep link with no history goes home', async ({ page }) => {
    await page.goto('/explore');
    await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0); // a tab page
    await page.goto('/movie/ddlj'); // opened directly, nothing to go back to
    await page.getByRole('button', { name: 'Back' }).tap();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole('link', { name: /explore/i }).first().tap();
    await expect(page).toHaveURL(/\/explore$/);
    await page.goto('/movies');
    await page.locator('a[href^="/movie/"]').first().tap();
    await expect(page).toHaveURL(/\/movie\//);
    await page.getByRole('button', { name: 'Back' }).tap();
    await expect(page).toHaveURL(/\/movies$/);
  });
});

test.describe('search beyond the catalogue', () => {
  // Data API-shaped results as SK's /api/youtube/search returns them (YouTube search needs a server key).
  const track = (id, title, channelTitle, duration = 210) => ({
    id: `youtube:${id}`,
    title,
    artist: channelTitle.replace(/\s+-\s+Topic$/i, ''),
    artistIds: [],
    album: null,
    artwork: null,
    duration,
    durationSec: duration,
    year: 2026,
    genres: [],
    moods: [],
    provider: 'youtube',
    providerTrackId: id,
    playbackType: 'youtube_embed',
    playbackAvailability: 'available',
    streamUrl: null,
    rights: { streaming: true, download: false, commercialUse: false, license: 'YouTube Terms of Service (official embedded player)', licenseUrl: 'https://www.youtube.com/t/terms', attribution: `${channelTitle} on YouTube`, sourceUrl: `https://www.youtube.com/watch?v=${id}` },
    sourceMeta: { channelTitle, channelId: `UC${id}`, licensedContent: true },
  });

  test('a song that is not in the catalogue is found on YouTube, official uploads only', async ({ page }) => {
    await page.route('**/api/providers', (route) => route.fulfill({ json: { ok: true, data: { youtube: { search: true, embed: true, links: true }, jamendo: { search: false } } } }));
    let searches = 0;
    await page.route('**/api/youtube/search?*', (route) => {
      searches += 1;
      route.fulfill({
        json: {
          ok: true,
          data: [
            track('Offic000001', 'Brand New Punjabi Song', 'Some Singer - Topic'),
            track('Label000001', 'Brand New Punjabi Song | Some Singer | Official Video', 'Speed Records'),
            track('FanUp000001', 'Brand New Punjabi Song (Lyrics)', 'Punjabi Lyrics Hub'),
            track('Remix000001', 'Brand New Punjabi Song (Slowed + Reverb)', 'Some Singer - Topic'),
            track('Short000001', 'Brand New Punjabi Song #shorts', 'Speed Records', 30),
          ],
        },
      });
    });
    await page.goto('/search?q=brand%20new%20punjabi%20song%20some%20singer');
    await page.getByRole('button', { name: /^Search YouTube for/ }).tap();
    const results = page.getByRole('list', { name: 'YouTube · official uploads results' });
    await expect(results.getByRole('listitem')).toHaveCount(2);
    await expect(results).toContainText('Some Singer');
    await expect(results).not.toContainText('Lyrics');
    await expect(page.getByText(/3 other uploads were left out/)).toBeVisible();
    expect(searches).toBe(1);
  });

  test('without a YouTube key, the page says how to get every song', async ({ page }) => {
    await page.route('**/api/providers', (route) => route.fulfill({ json: { ok: true, data: { youtube: { search: false, embed: true, links: true }, jamendo: { search: false } } } }));
    await page.goto('/search?q=a%20song%20that%20is%20not%20here%20xyz');
    await page.getByRole('button', { name: /^Search YouTube for/ }).tap();
    await expect(page.getByText(/not switched on for this site yet/)).toBeVisible();
  });
});
