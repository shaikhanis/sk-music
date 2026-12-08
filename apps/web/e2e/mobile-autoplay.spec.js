import { devices, expect, test } from '@playwright/test';

// A phone whose browser lets media start only from a tap inside the player itself, as Safari on
// iPhone does. Chrome stays the browser (no WebKit in this suite).
const { defaultBrowserType: _ignored, ...pixel } = devices['Pixel 7'];
test.use({ ...pixel, launchOptions: { args: ['--autoplay-policy=user-gesture-required'] } });

const live = !process.env.SK_E2E_OFFLINE;
const yt = (page) => page.locator('.sk-yt-stage__frame').getAttribute('data-yt-state');

test.describe('phones that need a tap on the video (live)', () => {
  test.skip(!live, 'needs internet access to youtube.com');
  test.setTimeout(120_000);

  test('says to tap the video, then plays, and later songs start by themselves', async ({ page }) => {
    await page.goto('/search?q=tum%20hi%20ho');
    await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Tum Hi Ho/ }).first().tap();
    const stage = page.getByTestId('youtube-stage');
    await expect(stage.getByText(/Tap ▶ on the video once to start/)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('region', { name: 'Player', exact: true })).toContainText('Tap ▶ on the video to start');
    const box = await stage.locator('iframe').boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => yt(page), { timeout: 60_000, intervals: [500] }).toBe('1');
    await expect(stage.getByText(/Tap ▶ on the video once/)).toBeHidden();
    await page.getByRole('region', { name: 'Player', exact: true }).getByRole('button', { name: 'Next' }).first().tap();
    await expect.poll(() => yt(page), { timeout: 60_000, intervals: [500] }).toBe('1');
  });
});
