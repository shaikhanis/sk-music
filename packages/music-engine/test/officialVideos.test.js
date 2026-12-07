import { describe, expect, it } from 'vitest';
import { createMusicEngine, OFFICIAL_VIDEOS, officialVideoFor } from '../src/index.js';

// The live check (public, embeddable, official) is `npm run verify:videos`; this guards the data shape.
describe('curated official YouTube uploads', () => {
  const { catalogue } = createMusicEngine();
  const entries = Object.entries(OFFICIAL_VIDEOS);

  it('covers most of the catalogue with valid, unique video ids for real songs', () => {
    expect(entries.length).toBeGreaterThanOrEqual(150);
    for (const [trackId, videoId] of entries) {
      expect(catalogue.getTrack(trackId), trackId).toBeTruthy();
      expect(videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
    }
    expect(new Set(entries.map(([, id]) => id)).size).toBe(entries.length);
  });

  it('looks entries up safely', () => {
    expect(officialVideoFor('mere-sapno-ki-rani')).toBe(OFFICIAL_VIDEOS['mere-sapno-ki-rani']);
    expect(officialVideoFor('no-such-song')).toBeNull();
    expect(officialVideoFor('constructor')).toBeNull();
    expect(Object.isFrozen(OFFICIAL_VIDEOS)).toBe(true);
  });
});
