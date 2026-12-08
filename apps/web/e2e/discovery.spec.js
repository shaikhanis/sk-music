import { expect, test } from '@playwright/test';
import { normalizeItunesSong } from '../../../packages/music-engine/src/providers/itunes.js';
import { noAuthorisedSource, trackErrors } from './helpers.js';

/**
 * Discovery beyond the SK catalogue, with Apple's answers recorded (no network): region shelves,
 * search, Apple previews labelled as previews, and the assistant's numbered answers.
 */
const row = (trackId, trackName, artistName) => ({
  kind: 'song',
  trackId,
  trackName,
  artistName,
  artistId: 900,
  collectionId: 500 + trackId,
  collectionName: 'Coke Studio Season 14',
  previewUrl: `https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/test/${trackId}.m4a`,
  trackViewUrl: `https://music.apple.com/in/album/x/${500 + trackId}?i=${trackId}`,
  releaseDate: '2022-02-07T00:00:00Z',
  trackTimeMillis: 224000,
  primaryGenreName: 'Pop',
});
const SONGS = [row(11, 'Pasoori', 'Ali Sethi & Shae Gill'), row(12, 'Kana Yaari', 'Kaifi Khalil, Eva B & Abdul Wahab Bugti'), row(13, 'Tu Jhoom', 'Naseebo Lal & Abida Parveen')].map((r) =>
  normalizeItunesSong(r),
);

/** One second of silence as a WAV file, standing in for Apple's preview audio. */
function silentWav(seconds = 1, rate = 8000) {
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
  await page.route('**/api/providers', (route) => route.fulfill(ok({ youtube: { search: false, embed: true, links: true }, jamendo: { search: false } })));
  await page.route('**/api/discover/shelf?*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('id');
    return route.fulfill(ok({ id, title: id, subtitle: '', source: 'editorial', songs: SONGS }));
  });
  await page.route('**/api/discover/search?*', (route) =>
    route.fulfill(ok({ query: 'pasoori', country: 'IN', songs: SONGS.slice(0, 1), albums: [], artists: [{ id: '900', name: 'Ali Sethi', genre: 'Pop', sourceUrl: null }] })),
  );
  await page.route('https://audio-ssl.itunes.apple.com/**', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav() }));
  // No official upload is recorded for these songs (mocked keyless lookup).
  await page.route('**/api/youtube/official?*', (route) => route.fulfill(ok([])));
});

test('with no full-length source, SK asks before playing Apple’s preview, then labels it', async ({ page }) => {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/music/pakistani');
  await expect(page.getByRole('heading', { level: 1, name: 'Pakistani Music' })).toBeVisible();
  const shelf = page.getByRole('region', { name: 'Coke Studio Pakistan' });
  await expect(shelf.getByRole('heading', { name: 'Coke Studio Pakistan' })).toBeVisible();
  await expect(shelf.getByText('Pasoori')).toBeVisible();
  await shelf.getByRole('button', { name: 'Play Pasoori' }).click();

  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByRole('button', { name: 'Open full-screen player for Pasoori' })).toBeVisible();
  // The question, not a preview playing by itself.
  await expect(dock.getByText('Full song playback unavailable.').filter({ visible: true }).first()).toBeVisible();
  await expect(dock.locator('.sk-source-badge--preview').filter({ visible: true })).toHaveCount(0);
  await expect(dock.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  // The full song is always one tap away on YouTube itself (a link, opened in a new tab).
  const onYouTube = dock.getByRole('link', { name: 'Full song on YouTube' }).filter({ visible: true }).first();
  await expect(onYouTube).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/results\?search_query=Pasoori\+Ali\+Sethi/);
  await expect(onYouTube).toHaveAttribute('target', '_blank');
  await dock.getByRole('button', { name: 'Play 30-second preview' }).filter({ visible: true }).first().click();
  await expect(dock.locator('.sk-source-badge--preview').filter({ visible: true })).toBeVisible();
  await expect(dock.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(dock.getByText('Playback unavailable')).toHaveCount(0);

  // Wide screens show the Now Playing panel with the source and an honest lyrics note.
  const panel = page.getByRole('complementary', { name: 'Now playing' });
  await expect(panel.getByText('30-second preview from Apple Music')).toBeVisible();
  await expect(panel.getByText(/lyrics aren’t available/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test('search adds Apple’s catalogue after SK’s own results', async ({ page }) => {
  await page.goto('/search?q=pasoori');
  const section = page.getByRole('region', { name: 'More songs, artists and albums' });
  await expect(section.getByRole('heading', { name: 'More songs, artists and albums' })).toBeVisible();
  await expect(section.getByText('Pasoori').first()).toBeVisible();
  await expect(section.getByRole('link', { name: /Ali Sethi/ })).toHaveAttribute('href', '/discover/artist/900');
});

test('the assistant numbers its answer, and “play number 2” plays the second song', async ({ page }) => {
  await page.goto('/assistant');
  const input = page.locator('#sk-assistant-input');
  await input.fill('play kishore kumar romantic songs');
  await input.press('Enter');
  const second = page.getByRole('button', { name: /^Play number 2: / }).last();
  await expect(second).toBeVisible();
  const title = (await second.getAttribute('aria-label')).replace(/^Play number 2: /, '');
  await input.fill('play number 2');
  await input.press('Enter');
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByRole('button', { name: `Open full-screen player for ${title}` })).toBeVisible();
});

test('a bare artist request gets a follow-up question with quick answers', async ({ page }) => {
  await page.goto('/assistant');
  const input = page.locator('#sk-assistant-input');
  await input.fill('play arijit singh');
  await input.press('Enter');
  await expect(page.getByText(/Arijit Singh’s romantic songs, latest releases, or popular songs\?/)).toBeVisible();
  await page.getByRole('button', { name: 'Romantic', exact: true }).click();
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.getByRole('button', { name: /^Open full-screen player for / })).toBeVisible();
});

test('a catalogue song with no full-length source plays Apple’s preview of the same recording', async ({ page }) => {
  await noAuthorisedSource(page, { previews: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/movie/ddlj');
  await page.getByRole('button', { name: /play soundtrack/i }).click();
  const dock = page.getByRole('region', { name: 'Player', exact: true });
  await expect(dock.locator('.sk-source-badge--preview').filter({ visible: true })).toBeVisible();
  await expect(page.getByTestId('youtube-stage')).toBeHidden();
  await dock.getByRole('button', { name: 'Open full-screen player', exact: true }).click();
  const source = page.getByRole('dialog').getByLabel('Playback source');
  await expect(source).toContainText('30-second preview from Apple Music');
  await expect(source.getByRole('link', { name: /full song on Apple Music/i })).toHaveAttribute('href', /^https:\/\/music\.apple\.com\//);
});

test('on a phone, the full-screen player fits while a preview plays', async ({ page }) => {
  await noAuthorisedSource(page, { previews: true });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/search?q=tum%20hi%20ho');
  await page.getByRole('list', { name: 'Song results' }).getByRole('button', { name: /^Play Tum Hi Ho/ }).first().click();
  await page.getByRole('region', { name: 'Player', exact: true }).getByRole('button', { name: /^Open full-screen player for/ }).click();
  const fs = page.getByRole('dialog');
  await expect(fs.locator('.sk-source-badge--preview').filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(2500); // let the artwork glow "breathe" at its largest
  expect(await fs.locator('.sk-fs').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});
