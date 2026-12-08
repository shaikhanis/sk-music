import { describe, expect, it } from 'vitest';
import { validateTrack } from '@sk/api-contracts';
import {
  bestItunesMatch,
  dedupeSongs,
  itunesArtwork,
  itunesMatchScore,
  normalizeItunesAlbum,
  normalizeItunesSong,
  previewSource,
  soundtrackTitle,
} from '../src/providers/itunes.js';
import { artistInfoFromPage, imageCredit, pickArtistPage, wikipediaSearchUrl } from '../src/providers/wikipedia.js';
import { assembleShelf, REGION_PAGES, SHELF_IDS, SHELVES } from '../src/discover/shelves.js';
import { appleMusicUrl, unpackArtwork, unpackPreview } from '../src/catalogue/mediaPack.js';
import { createMusicEngine } from '../src/index.js';

// Recorded-shape iTunes Search API rows (no network).
const row = (over = {}) => ({
  kind: 'song',
  wrapperType: 'track',
  trackId: 1440841234,
  artistId: 2715720,
  collectionId: 1440841000,
  trackName: 'Tum Hi Ho',
  artistName: 'Mithoon & Arijit Singh',
  collectionName: 'Aashiqui 2 (Original Motion Picture Soundtrack)',
  artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/aa/bb/cc/source/100x100bb.jpg',
  previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/x/y/z.m4a',
  trackViewUrl: 'https://music.apple.com/in/album/tum-hi-ho/1440841000?i=1440841234&uo=4',
  releaseDate: '2013-04-05T07:00:00Z',
  trackTimeMillis: 262000,
  primaryGenreName: 'Bollywood',
  trackExplicitness: 'notExplicit',
  ...over,
});

describe('Apple (iTunes Search API) normalisation', () => {
  it('turns a song row into metadata that never plays by itself', () => {
    const t = normalizeItunesSong(row());
    expect(t).toMatchObject({ id: 'itunes:1440841234', provider: 'itunes', title: 'Tum Hi Ho', year: 2013, durationSec: 262, playbackType: 'none', movieTitle: 'Aashiqui 2' });
    expect(t.refs).toEqual({ artistId: '2715720', collectionId: '1440841000', country: 'IN' });
    expect(t.artwork).toBe('https://is1-ssl.mzstatic.com/image/thumb/Music/v4/aa/bb/cc/source/600x600bb.jpg');
    expect(t.rights.streaming).toBe(false);
    expect(validateTrack(t)).toEqual([]);
  });

  it('keeps a preview only from Apple’s own audio host', () => {
    expect(normalizeItunesSong(row()).preview.url).toMatch(/^https:\/\/audio-ssl\.itunes\.apple\.com\//);
    expect(normalizeItunesSong(row({ previewUrl: 'https://evil.example/a.m4a' })).preview).toBeNull();
    expect(normalizeItunesSong(row({ previewUrl: 'http://audio-ssl.itunes.apple.com/a.m4a' })).preview).toBeNull();
  });

  it('rejects rows that are not songs or lack names', () => {
    expect(normalizeItunesSong(row({ kind: 'music-video' }))).toBeNull();
    expect(normalizeItunesSong(row({ trackName: '' }))).toBeNull();
    expect(normalizeItunesSong(null)).toBeNull();
  });

  it('builds a separate, labelled 30-second preview source', () => {
    const preview = previewSource(normalizeItunesSong(row()));
    expect(preview).toMatchObject({ id: 'itunes-preview:1440841234', playbackType: 'direct_audio', isPreview: true, durationSec: 30 });
    expect(preview.rights).toMatchObject({ streaming: true, download: false, license: 'Apple Music 30-second preview' });
    expect(validateTrack(preview)).toEqual([]);
    expect(previewSource({ id: 'x', title: 'x', preview: { url: 'https://cdn.example/x.mp3' } })).toBeNull();
  });

  it('reads film names and singles from album titles', () => {
    expect(soundtrackTitle('Rockstar (Original Motion Picture Soundtrack)')).toBe('Rockstar');
    expect(soundtrackTitle('Some Album')).toBeNull();
    const album = normalizeItunesAlbum({ wrapperType: 'collection', collectionId: 1, collectionName: 'Pasoori - Single', artistName: 'Ali Sethi', artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg' });
    expect(album).toMatchObject({ id: '1', isSingle: true });
  });

  it('only resizes artwork on Apple’s image host', () => {
    expect(itunesArtwork('https://is3-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg', 300)).toBe('https://is3-ssl.mzstatic.com/image/thumb/x/300x300bb.jpg');
    expect(itunesArtwork('https://example.com/x/100x100bb.jpg')).toBeNull();
  });

  it('drops the same recording seen in two storefronts', () => {
    const a = normalizeItunesSong(row());
    const b = normalizeItunesSong(row({ trackId: 99, collectionName: 'Best of Arijit' }), { country: 'PK' });
    const c = normalizeItunesSong(row({ trackId: 100, trackName: 'Chahun Main Ya Naa' }));
    expect(dedupeSongs([a, b, c]).map((t) => t.id)).toEqual(['itunes:1440841234', 'itunes:100']);
  });
});

describe('matching SK songs to Apple recordings', () => {
  const song = { title: 'Tum Hi Ho', artistNames: ['Arijit Singh', 'Mithoon'], year: 2013, movieTitle: 'Aashiqui 2' };

  it('accepts the same recording from the film soundtrack', () => {
    expect(itunesMatchScore(song, row())).toBeGreaterThanOrEqual(70);
    expect(bestItunesMatch(song, [row()])).not.toBeNull();
  });

  it('rejects covers, remixes, other versions and other singers', () => {
    for (const trackName of ['Tum Hi Ho (Remix)', 'Tum Hi Ho - Unplugged', 'Tum Hi Ho (Female Version)', 'Tum Hi Ho (Duet)', 'Tum Hi Ho Lofi', 'Something Else']) {
      expect(itunesMatchScore(song, row({ trackName })), trackName).toBe(0);
    }
    expect(itunesMatchScore(song, row({ artistName: 'Some Cover Band' }))).toBe(0);
  });

  it('allows credits that do not change the recording', () => {
    expect(itunesMatchScore(song, row({ trackName: 'Tum Hi Ho (From "Aashiqui 2")' }))).toBeGreaterThan(0);
  });

  it('prefers no match to a weak one', () => {
    const weak = row({ collectionName: 'Love Hits', releaseDate: '1990-01-01T00:00:00Z', artistName: 'Arijit Singh' });
    expect(bestItunesMatch({ ...song, artistNames: ['Arijit Singh'] }, [{ ...weak, trackName: 'Tum Hi Ho Dil' }])).toBeNull();
  });
});

describe('Wikipedia artist info', () => {
  it('asks for free images only, with a generic query', () => {
    const url = new URL(wikipediaSearchUrl('Atif Aslam'));
    expect(url.origin).toBe('https://en.wikipedia.org');
    expect(url.searchParams.get('pilicense')).toBe('free');
  });

  it('picks the article whose title is the artist and is about music', () => {
    const pages = [
      { title: 'Atif Aslam discography', description: 'list', index: 2 },
      { title: 'Atif Aslam', description: 'Pakistani singer (born 1983)', index: 1 },
    ];
    expect(pickArtistPage('Atif Aslam', pages).title).toBe('Atif Aslam');
    expect(pickArtistPage('Atif Aslam', [{ title: 'Atif Aslam', description: 'Pakistani cricketer' }])).toBeNull();
  });

  it('keeps a photo only when its licence is free, with the credit', () => {
    const info = (license) => ({ query: { pages: [{ imageinfo: [{ descriptionurl: 'https://commons.wikimedia.org/wiki/File:X.jpg', extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<a href="#">Jane Doe</a>' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' } } }] }] } });
    expect(imageCredit(info('CC BY-SA 4.0'))).toEqual({ license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', author: 'Jane Doe', filePage: 'https://commons.wikimedia.org/wiki/File:X.jpg' });
    expect(imageCredit(info('Fair use'))).toBeNull();

    const page = { title: 'Atif Aslam', description: 'Pakistani singer', extract: 'Atif  Aslam is a singer.', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a.jpg/480px-a.jpg', width: 480, height: 600 } };
    const withPhoto = artistInfoFromPage(page, imageCredit(info('CC BY 2.0')));
    expect(withPhoto.image).toMatchObject({ url: page.thumbnail.source, license: 'CC BY 2.0', author: 'Jane Doe' });
    expect(withPhoto.extract).toBe('Atif Aslam is a singer.');
    expect(withPhoto.textLicense.name).toBe('CC BY-SA 4.0');
    expect(artistInfoFromPage(page, null).image).toBeNull();
    expect(artistInfoFromPage({ ...page, thumbnail: { source: 'https://example.com/x.jpg' } }, imageCredit(info('CC0'))).image).toBeNull();
  });
});

describe('editorial shelves', () => {
  const song = (id, title, artist, album, releaseDate = '2024-01-01') => normalizeItunesSong(row({ trackId: id, trackName: title, artistName: artist, collectionName: album, releaseDate: `${releaseDate}T00:00:00Z` }));

  it('defines every region page from existing shelves', () => {
    for (const page of Object.values(REGION_PAGES)) for (const id of page.shelves) expect(SHELF_IDS).toContain(id);
    expect(REGION_PAGES.pakistani.shelves).toEqual(expect.arrayContaining(['coke-studio-pakistan', 'psl']));
  });

  it('keeps only songs credited to the shelf’s artists, newest first', () => {
    const shelf = SHELVES['pakistani-pop'];
    const lists = [[song(1, 'Old', 'Atif Aslam', 'A', '2010-01-01'), song(2, 'Junoon', 'Mitraz', 'B')], [song(3, 'New', 'Ali Zafar', 'C', '2025-01-01')], []];
    expect(assembleShelf(shelf, lists).map((t) => t.title)).toEqual(['New', 'Old']);
  });

  it('keeps Coke Studio Pakistan sessions and drops other editions', () => {
    const shelf = SHELVES['coke-studio-pakistan'];
    const lists = [[song(1, 'Pasoori', 'Ali Sethi & Shae Gill', 'Coke Studio Season 14'), song(2, 'Song', 'X', 'Coke Studio Bharat'), song(3, 'Other', 'Y', 'Random Album')]];
    expect(assembleShelf(shelf, lists).map((t) => t.title)).toEqual(['Pasoori']);
  });
});

describe('packed catalogue media', () => {
  it('unpacks only to Apple hosts', () => {
    expect(unpackArtwork('2|Music/v4/a/b/c/x.jpg')).toBe('https://is2-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/x.jpg/600x600bb.jpg');
    expect(unpackArtwork('https://evil.example/x.jpg')).toBeNull();
    expect(unpackPreview('AudioPreview/v4/a/b.m4a')).toBe('https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/v4/a/b.m4a');
    expect(unpackPreview('../../x?y=1')).toBeNull();
    expect(appleMusicUrl({ itunesId: 5, collectionId: 7, country: 'PK' })).toBe('https://music.apple.com/pk/album/7?i=5');
    expect(appleMusicUrl({ collectionId: 'x' })).toBeNull();
  });

  it('gives catalogue songs real artwork and labelled previews', () => {
    const { catalogue } = createMusicEngine();
    const withArt = catalogue.allTracks().filter((t) => t.artwork);
    expect(withArt.length).toBeGreaterThan(150);
    for (const t of withArt) expect(t.artwork).toMatch(/^https:\/\/is\d+-ssl\.mzstatic\.com\//);
    for (const t of catalogue.allTracks().filter((x) => x.preview)) {
      expect(t.preview.url).toMatch(/^https:\/\/audio-ssl\.itunes\.apple\.com\//);
      expect(t.playbackType).not.toBe('direct_audio'); // a preview is never the song's own source
    }
    for (const a of catalogue.allArtists().filter((x) => x.photo)) expect(a.photo).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\//);
  });
});
