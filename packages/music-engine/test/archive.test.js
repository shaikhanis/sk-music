import { describe, expect, it } from 'vitest';
import { isPlayable, validateTrack } from '@sk/api-contracts';
import { archiveLicense, archiveQuery, normalizeArchiveItem, normalizeArchiveTracks, parseArchiveLength } from '../src/providers/archive.js';
import { chartIdsFromFeed } from '../src/providers/itunes.js';

// Shapes recorded from archive.org's metadata and search APIs (trimmed). No network.
const release = (overrides = {}) => ({
  metadata: {
    identifier: 'nl123_release',
    title: 'Night Tapes',
    creator: 'Some Netlabel Artist',
    year: '2011',
    licenseurl: 'http://creativecommons.org/licenses/by-nd-nc/3.0/',
    collection: ['nl123', 'netlabels'],
    ...overrides,
  },
  files: [
    { name: '10_-_closing.mp3', source: 'original', format: 'VBR MP3', length: '02:26', title: 'Closing' },
    { name: '02_-_second.mp3', source: 'original', format: 'VBR MP3', length: '146.6' },
    { name: '02_-_second_64kb.mp3', source: 'derivative', format: '64Kbps MP3', original: '02_-_second.mp3' },
    { name: '01_-_first.flac', source: 'original', format: 'Flac' },
    { name: '01_-_first.mp3', source: 'derivative', format: '64Kbps MP3', original: '01_-_first.flac' },
    { name: '01_-_first_vbr.mp3', source: 'derivative', format: 'VBR MP3', original: '01_-_first.flac' },
    { name: '__ia_thumb.jpg', source: 'derivative', format: 'Item Tile' },
    { name: 'sample_preview.mp3', source: 'original', format: 'VBR MP3' },
  ],
});

describe('Internet Archive licences', () => {
  it('names Creative Commons licences, in the standard order', () => {
    expect(archiveLicense('http://creativecommons.org/licenses/by-nd-nc/3.0/')).toEqual({ name: 'CC BY-NC-ND 3.0', url: 'https://creativecommons.org/licenses/by-nd-nc/3.0/' });
    expect(archiveLicense('https://creativecommons.org/licenses/by-sa/4.0/')?.name).toBe('CC BY-SA 4.0');
    expect(archiveLicense('https://creativecommons.org/publicdomain/zero/1.0/')?.name).toBe('CC0 1.0');
    expect(archiveLicense('https://creativecommons.org/publicdomain/mark/1.0/')?.name).toBe('Public Domain Mark');
  });

  it('refuses anything that is not a Creative Commons licence', () => {
    for (const url of [null, '', 'https://example.com/licenses/by/4.0/', 'https://creativecommons.org/licenses/nc-nd/3.0/', 'https://creativecommons.org/licenses/by-xx/3.0/', 'javascript:alert(1)']) {
      expect(archiveLicense(url), String(url)).toBeNull();
    }
  });

  it('reads lengths in seconds or as a clock', () => {
    expect(parseArchiveLength('146.63')).toBe(147);
    expect(parseArchiveLength('02:26')).toBe(146);
    expect(parseArchiveLength('1:02:26')).toBe(3746);
    expect(parseArchiveLength('soon')).toBe(0);
    expect(parseArchiveLength(undefined)).toBe(0);
  });
});

describe('Internet Archive releases', () => {
  it('keeps one MP3 per recording, the best copy, in release order', () => {
    const { item, tracks } = normalizeArchiveTracks(release());
    expect(item).toMatchObject({ id: 'nl123_release', title: 'Night Tapes', license: 'CC BY-NC-ND 3.0', year: 2011 });
    expect(tracks.map((t) => t.providerTrackId)).toEqual(['nl123_release/01_-_first_vbr.mp3', 'nl123_release/02_-_second.mp3', 'nl123_release/10_-_closing.mp3']);
    expect(tracks.map((t) => t.title)).toEqual(['first', 'second', 'Closing']);
    expect(tracks.map((t) => t.duration)).toEqual([0, 147, 146]);
  });

  it('builds tracks the player may play, with licence and attribution', () => {
    const { tracks } = normalizeArchiveTracks(release());
    for (const t of tracks) {
      expect(validateTrack(t), t.id).toEqual([]);
      expect(isPlayable(t)).toBe(true);
      expect(t.streamUrl).toMatch(/^https:\/\/archive\.org\/download\/nl123_release\//);
      expect(t.rights).toMatchObject({ streaming: true, download: false, commercialUse: false, license: 'CC BY-NC-ND 3.0' });
      expect(t.rights.attribution).toContain('Internet Archive');
    }
  });

  it('plays nothing outside the netlabels collection or without a CC licence', () => {
    expect(normalizeArchiveTracks(release({ collection: ['opensource_audio'] })).tracks).toEqual([]);
    expect(normalizeArchiveTracks(release({ licenseurl: undefined })).tracks).toEqual([]);
    expect(normalizeArchiveTracks(release({ identifier: '../etc' })).item).toBeNull();
    expect(normalizeArchiveTracks({}).tracks).toEqual([]);
  });

  it('lists a search result only with a valid id and licence', () => {
    expect(normalizeArchiveItem({ identifier: 'abc', title: 'A', licenseurl: 'https://creativecommons.org/licenses/by/3.0/' })).toMatchObject({
      id: 'abc',
      artist: 'Various artists',
      artwork: 'https://archive.org/services/img/abc',
      sourceUrl: 'https://archive.org/details/abc',
    });
    expect(normalizeArchiveItem({ identifier: 'abc', title: 'A' })).toBeNull();
    expect(normalizeArchiveItem({ identifier: '<script>', licenseurl: 'https://creativecommons.org/licenses/by/3.0/' })).toBeNull();
  });
});

describe('Internet Archive search query', () => {
  it('keeps to netlabel audio under Creative Commons', () => {
    const q = archiveQuery('lofi piano', { any: true });
    expect(q).toContain('title:(lofi OR piano)');
    expect(q).toMatch(/AND collection:netlabels AND mediatype:audio AND licenseurl:\*creativecommons\.org\*$/);
    expect(archiveQuery('lofi piano')).toContain('title:(lofi AND piano)');
  });

  it('strips search syntax, so words cannot widen the search', () => {
    const q = archiveQuery('x) OR collection:(*) NOT "y"');
    expect(q.startsWith('(title:(x AND collection AND y)')).toBe(true);
    expect(q.match(/collection:/g)).toHaveLength(1);
    expect(archiveQuery('  ()*: ')).toBeNull();
    expect(archiveQuery(null)).toBeNull();
  });
});

describe('iTunes Store charts', () => {
  it('reads song ids from the chart feed, in chart order, without repeats', () => {
    const entry = (id) => ({ id: { attributes: { 'im:id': id } } });
    const feed = { feed: { entry: [entry('3'), entry('1'), entry('3'), entry('bad'), { id: {} }, entry('2')] } };
    expect(chartIdsFromFeed(feed)).toEqual(['3', '1', '2']);
    expect(chartIdsFromFeed(feed, { limit: 2 })).toEqual(['3', '1']);
    expect(chartIdsFromFeed({ feed: { entry: entry('9') } })).toEqual(['9']); // one entry comes as an object
    expect(chartIdsFromFeed({ feed: {} })).toEqual([]);
    expect(chartIdsFromFeed(null)).toEqual([]);
  });
});
