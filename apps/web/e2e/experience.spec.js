import { expect, test } from '@playwright/test';
import { normalizeItunesSong } from '../../../packages/music-engine/src/providers/itunes.js';
import { normalizeAudiusTrack } from '../../../packages/music-engine/src/providers/audius.js';
import { normalizeYouTubeVideo } from '../../../packages/music-engine/src/providers/youtube.js';
import { noAuthorisedSource, noFreeSource, silentWav, trackErrors } from './helpers.js';

/**
 * The listening experience on a 390×844 phone and on a desktop, with no network needed:
 *  - Home: at most six shelves, no developer wording anywhere a listener looks;
 *  - a new release plays in the same page (no popup, no new tab, no redirect);
 *  - the video never goes fullscreen and never covers the top bar, mini player or tabs;
 *  - the Now Playing sheet opens and closes (button, swipe on phones, Back);
 *  - a free song plays ad-free, without the video player;
 *  - a video YouTube refuses to embed (error 150) is skipped to the next song with a toast.
 *
 * YouTube's player script is replaced by a tiny stand-in for these tests only (the live embed is
 * covered in playback.spec.js): it reports PLAYING for any video, and error 150 for ids that
 * start with "BLOCK", as YouTube does for videos whose owner disabled embedding.
 */
const FAKE_IFRAME_API = `(() => {
  const S = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };
  function Player(target, opts) {
    const el = document.createElement('iframe');
    el.src = 'about:blank';
    el.title = 'Test video player';
    el.style.width = '100%';
    el.style.height = '100%';
    target.replaceWith(el);
    this._el = el; this._ev = opts.events || {}; this._state = S.UNSTARTED;
    window.__ytLoads = window.__ytLoads || [];
    setTimeout(() => this._ev.onReady && this._ev.onReady({ target: this }), 0);
  }
  Player.prototype._set = function (s) { this._state = s; this._ev.onStateChange && this._ev.onStateChange({ data: s, target: this }); };
  Player.prototype._load = function (o, play) {
    const id = (o && o.videoId) || o; window.__ytLoads.push(id);
    setTimeout(() => (/^BLOCK/.test(id) ? this._ev.onError && this._ev.onError({ data: 150, target: this }) : this._set(play ? S.PLAYING : S.CUED)), 50);
  };
  Player.prototype.loadVideoById = function (o) { this._load(o, true); };
  Player.prototype.cueVideoById = function (o) { this._load(o, false); };
  Player.prototype.playVideo = function () { this._set(S.PLAYING); };
  Player.prototype.pauseVideo = function () { this._set(S.PAUSED); };
  Player.prototype.stopVideo = function () { this._state = S.UNSTARTED; };
  Player.prototype.seekTo = function () {};
  Player.prototype.getCurrentTime = function () { return 0; };
  Player.prototype.getDuration = function () { return 240; };
  Player.prototype.getPlayerState = function () { return this._state; };
  Player.prototype.setVolume = function () {};
  Player.prototype.mute = function () {};
  Player.prototype.unMute = function () {};
  Player.prototype.isMuted = function () { return false; };
  Player.prototype.getIframe = function () { return this._el; };
  Player.prototype.destroy = function () { this._el.remove(); };
  window.YT = { Player, PlayerState: S };
  if (typeof window.onYouTubeIframeAPIReady === 'function') window.onYouTubeIframeAPIReady();
})();`;

const ok = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
const NEW_SONG = normalizeItunesSong({
  kind: 'song',
  trackId: 71,
  trackName: 'Zqx New Release',
  artistName: 'Arijit Singh',
  artistId: 901,
  collectionId: 571,
  collectionName: 'Zqx New Release - Single',
  previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/test/71.m4a',
  trackViewUrl: 'https://music.apple.com/in/album/x/571?i=71',
  releaseDate: '2026-11-20T00:00:00Z',
  trackTimeMillis: 240000,
  primaryGenreName: 'Bollywood',
});
const video = (id, title, channelTitle = 'YRF') =>
  normalizeYouTubeVideo({
    id,
    snippet: { title, channelTitle, thumbnails: {} },
    contentDetails: { duration: 'PT4M10S' },
    status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
  });

/** Words that belong in the admin console, never in front of a listener. */
const DEV_TEXT = /\b\d+ songs\b|API key|YOUTUBE_API_KEY|catalogue|quota|feature flag|Data API|iTunes|Jamendo|Audius|Internet Archive|intent:/i;

async function offlineMusic(page) {
  await noFreeSource(page);
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_IFRAME_API }));
  await page.route('**/api/discover/shelf?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill(ok({ id, title: id, subtitle: '', source: 'editorial', songs: [NEW_SONG] }));
  });
  await page.route('**/api/discover/free-shelf?*', (route) => route.fulfill(ok({ id: 'free', title: 'Free', subtitle: '', source: 'archive', items: [] })));
  await page.route('**/api/discover/search?*', (route) => route.fulfill(ok({ query: '', country: 'IN', songs: [], albums: [], artists: [] })));
}

/** YouTube search is set up; each song resolves to a label upload ("BLOCK…" ids refuse embedding). */
async function youTubeResolves(page, pick = () => 'GoodVideo01') {
  await page.route('**/api/providers', (route) => route.fulfill(ok({ youtube: { search: true, resolve: true, official: true, embed: true, links: true }, jamendo: { search: false }, audius: { search: false } })));
  await page.route('**/api/youtube/resolve?*', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') ?? '';
    const id = pick(q);
    return route.fulfill(ok({ query: q.toLowerCase(), videoId: id, alternates: [], title: q, channel: 'YRF', resolvedAt: new Date().toISOString(), tracks: [video(id, `${q} | Official Audio`)] }));
  });
}

const VIEWPORTS = [
  { name: 'phone 390×844', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, phone: true },
  { name: 'desktop', use: { viewport: { width: 1280, height: 800 } }, phone: false },
];

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use(vp.use);

    test('Home has at most six shelves and no developer wording; neither do the main pages', async ({ page }) => {
      const errors = trackErrors(page);
      await offlineMusic(page);
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/good (morning|afternoon|evening|night)|still up/i);
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { name: 'New releases' })).toBeVisible();
      const shelves = main.locator('section.sk-shelf');
      expect(await shelves.count()).toBeLessThanOrEqual(6);
      await expect(main.getByRole('link', { name: 'Browse all' })).toBeVisible();
      for (const path of ['/', '/search', '/search?q=lag%20ja%20gale', '/library', '/assistant', '/movie/ddlj', '/artist/kishore-kumar', '/settings']) {
        await page.goto(path);
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForTimeout(300);
        const text = await page.locator('body').innerText();
        expect(text, path).not.toMatch(DEV_TEXT);
      }
      expect(errors).toEqual([]);
    });

    test('a new release plays in the same page; the video never goes fullscreen or covers the bars', async ({ page, context }) => {
      const errors = trackErrors(page);
      await offlineMusic(page);
      await youTubeResolves(page);
      await page.goto('/');
      const shelf = page.getByRole('region', { name: 'New releases' }).first();
      await shelf.scrollIntoViewIfNeeded();
      await shelf.getByRole('button', { name: 'Play Zqx New Release' }).click();

      const dock = page.getByRole('region', { name: 'Player', exact: true });
      await expect(dock.getByRole('button', { name: 'Open Now Playing: Zqx New Release' })).toBeVisible();
      await expect(dock.getByRole('button', { name: 'Pause' }).filter({ visible: true }).first()).toBeVisible();
      const stage = page.getByTestId('youtube-stage');
      await expect(stage).toBeVisible();
      await expect(stage.locator('iframe')).toBeVisible();
      // Same page: no popup, no new tab, no redirect.
      expect(context.pages()).toHaveLength(1);
      expect(new URL(page.url()).pathname).toBe('/');
      // Nothing in the player sends the listener away (licence credits in the details panel may link out).
      await expect(dock.locator('a[target="_blank"]')).toHaveCount(0);
      await expect(stage.locator('a')).toHaveCount(0);
      await expect(page.locator('a[href*="youtube.com"]')).toHaveCount(0);

      // Never fullscreen; at least 200×200; clear of the top bar, the mini player and the tabs.
      expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
      await expect(stage.locator('iframe')).not.toHaveAttribute('allowfullscreen', /.*/);
      const card = await stage.boundingBox();
      const frame = await stage.locator('iframe').boundingBox();
      expect(frame.width).toBeGreaterThanOrEqual(200);
      expect(frame.height).toBeGreaterThanOrEqual(200);
      const dockBox = await dock.boundingBox();
      const top = await page.getByRole('banner').first().boundingBox();
      expect(card.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
      expect(card.y + card.height).toBeLessThanOrEqual(dockBox.y + 1);
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
      if (vp.phone) {
        const tabs = page.getByRole('navigation', { name: 'Primary' }).last();
        await expect(tabs).toBeVisible();
        const tabBox = await tabs.boundingBox();
        expect(card.y + card.height).toBeLessThanOrEqual(tabBox.y + 1);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });

    test('the Now Playing sheet opens with the video above the controls, and closes', async ({ page }) => {
      await offlineMusic(page);
      await youTubeResolves(page);
      await page.goto('/');
      const shelf = page.getByRole('region', { name: 'New releases' }).first();
      await shelf.scrollIntoViewIfNeeded();
      await shelf.getByRole('button', { name: 'Play Zqx New Release' }).click();
      const dock = page.getByRole('region', { name: 'Player', exact: true });
      const open = dock.getByRole('button', { name: 'Open Now Playing: Zqx New Release' });
      const sheet = page.getByRole('dialog', { name: /Now playing/i });
      const stage = page.getByTestId('youtube-stage');

      await open.click();
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(500); // the slide-up animation
      const slot = page.getByTestId('np-video-slot');
      await expect(slot).toBeVisible();
      await expect(stage).toHaveClass(/is-in-slot/);
      // 16:9 video, above the play button.
      const slotBox = await slot.boundingBox();
      expect(Math.abs(slotBox.width / slotBox.height - 16 / 9)).toBeLessThan(0.05);
      const play = await sheet.getByRole('button', { name: /^(Play|Pause)$/ }).first().boundingBox();
      expect(slotBox.y + slotBox.height).toBeLessThanOrEqual(play.y);
      await sheet.getByRole('button', { name: 'Close Now Playing' }).click();
      await expect(sheet).toBeHidden();
      await expect(stage).toHaveClass(/is-floating/);

      // The Back button (or gesture) closes the sheet first and keeps the page.
      await open.click();
      await expect(sheet).toBeVisible();
      await page.goBack();
      await expect(sheet).toBeHidden();
      expect(new URL(page.url()).pathname).toBe('/');

      if (vp.phone) {
        // Swipe down on the sheet's header closes it.
        await open.click();
        await expect(sheet).toBeVisible();
        await page.waitForTimeout(400); // the slide-up animation
        const grip = await sheet.locator('.sk-nps__eyebrow').first().boundingBox();
        const x = grip.x + grip.width / 2;
        const y = grip.y + grip.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + i * 30);
        await page.mouse.up();
        await expect(sheet).toBeHidden();
        expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
      }
    });

    test('a free song plays ad-free, without the video player', async ({ page }) => {
      await noAuthorisedSource(page);
      await page.route('**/api/providers', (route) => route.fulfill(ok({ youtube: { search: false, embed: true, links: true }, jamendo: { search: false }, audius: { search: true } })));
      const free = normalizeAudiusTrack({ id: 'E2eFree2', title: 'Lag Ja Gale', user: { name: 'Lata Mangeshkar', handle: 'lata', is_verified: true }, is_streamable: true, permalink: '/lata/lag-ja-gale' });
      await page.route('**/api/audius/search?*', (route) => route.fulfill(ok([free])));
      const requested = [];
      await page.route('https://api.audius.co/**', (route) => {
        requested.push(route.request().url());
        return route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() });
      });
      await page.goto('/search?q=Lag%20Ja%20Gale');
      await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: 'Play Lag Ja Gale', exact: true }).first().click();
      const dock = page.getByRole('region', { name: 'Player', exact: true });
      await expect(dock.locator('.sk-source-badge').filter({ visible: true }).first()).toHaveText('Ad-free');
      await expect(page.getByTestId('youtube-stage')).toBeHidden();
      expect(await page.locator('iframe').count()).toBe(0);
      await expect.poll(() => requested.length).toBeGreaterThan(0);
    });

    test('a video YouTube refuses to embed is skipped: the next song plays, with a quiet toast', async ({ page }) => {
      const errors = trackErrors(page);
      await noAuthorisedSource(page);
      await offlineMusic(page);
      // The first soundtrack song's only upload refuses embedding (YouTube error 150).
      await youTubeResolves(page, (q) => (/tujhe dekha/i.test(q) ? 'BLOCKED0001' : 'GoodVideo01'));
      await page.goto('/movie/ddlj');
      await page.getByRole('button', { name: /play soundtrack/i }).click();
      const dock = page.getByRole('region', { name: 'Player', exact: true });
      await expect(page.locator('.sk-toast').filter({ hasText: 'Couldn’t play “Tujhe Dekha To”. Playing the next song.' })).toBeVisible();
      await expect(dock.getByRole('button', { name: /^Open Now Playing: / })).not.toHaveAccessibleName('Open Now Playing: Tujhe Dekha To');
      await expect(dock.getByRole('button', { name: 'Pause' }).filter({ visible: true }).first()).toBeVisible();
      await expect(dock.getByText('This song can’t be played right now')).toHaveCount(0);
      expect(await page.evaluate(() => window.__ytLoads)).toEqual(expect.arrayContaining(['BLOCKED0001', 'GoodVideo01']));
      expect(errors).toEqual([]);
    });
  });
}
