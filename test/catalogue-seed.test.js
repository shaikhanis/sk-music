import { describe, expect, it } from 'vitest';
import { normalizeItunesSong } from '@sk/music-engine';
import { DEFAULT_TERMS, parseArgs, pendingSongs, SEARCH_UNITS, seedEntry } from '../scripts/build-catalogue-seed.mjs';

// An Apple search result shape (trimmed). No network.
const apple = (id, over = {}) =>
  normalizeItunesSong({ kind: 'song', trackId: id, trackName: `Song ${id}`, artistName: 'Arijit Singh', collectionName: 'Film (Original Motion Picture Soundtrack)', trackTimeMillis: 240000, releaseDate: '2015-01-01T00:00:00Z', previewUrl: 'https://audio-ssl.itunes.apple.com/x.m4a', artworkUrl100: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg', primaryGenreName: 'Bollywood', ...over });

describe('catalogue seed script', () => {
  it('reads its options, with quota-safe defaults', () => {
    const o = parseArgs(['--terms', 'Arijit Singh, Coke Studio', '--max-searches', '20', '--batch', '5', '--dry-run']);
    expect(o).toMatchObject({ terms: ['Arijit Singh', 'Coke Studio'], maxSearches: 20, batch: 5, dryRun: true, metadataOnly: false });
    expect(parseArgs([]).maxSearches * SEARCH_UNITS).toBeLessThan(10_000);
    expect(() => parseArgs(['--download-audio'])).toThrow(/Unknown option/);
    expect(DEFAULT_TERMS).toContain('bollywood 2026');
  });

  it('stores metadata only: never audio or preview clips', () => {
    const entry = seedEntry(apple(1));
    expect(entry).toMatchObject({ appleId: '1', title: 'Song 1', artist: 'Arijit Singh', youtube: null, checkedAt: null });
    expect(JSON.stringify(entry)).not.toMatch(/\.m4a|\.mp3|preview|streamUrl/i);
  });

  it('resumes: verified or already-checked songs are skipped, and the quota is respected', () => {
    const seed = { songs: { 1: seedEntry(apple(1)), 2: seedEntry(apple(2)), 3: seedEntry(apple(3)), 4: seedEntry(apple(4)) } };
    seed.songs[1].youtube = { videoId: 'Abc00000001' };
    seed.songs[2].checkedAt = '2026-12-08T00:00:00Z';
    expect(pendingSongs(seed, 90).map((s) => s.appleId)).toEqual(['3', '4']);
    expect(pendingSongs(seed, 1)).toHaveLength(1);
  });
});
