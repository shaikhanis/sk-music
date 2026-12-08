import { describe, expect, it } from 'vitest';
import { isPlayable, validateTrack } from '@sk/api-contracts';
import {
  createMusicEngine,
  isOfficialUpload,
  licenseNameFromUrl,
  normalizeJamendoTrack,
  normalizeYouTubeOEmbed,
  normalizeYouTubeVideo,
  parseIsoDuration,
  parseYouTubeUrl,
  selectSource,
  sourceQuery,
  titleMatches,
} from '../src/index.js';

// API *shape* fixtures for unit tests. They are never fetched or played; real playback is
// covered by the end-to-end suite against the real providers.
const ytVideo = (over = {}) => ({
  id: over.id ?? 'Aa1Bb2Cc3Dd',
  snippet: { title: 'Tum Hi Ho', channelTitle: 'Arijit Singh - Topic', channelId: 'UC1', publishedAt: '2013-04-01T00:00:00Z', thumbnails: { high: { url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' } }, liveBroadcastContent: 'none', ...over.snippet },
  contentDetails: { duration: 'PT4M22S', licensedContent: true, ...over.contentDetails },
  status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed', ...over.status },
});
const jmItem = (over = {}) => ({
  id: '1532771',
  name: 'Ocean Drive',
  duration: 245,
  artist_id: '7',
  artist_name: 'Indie Artist',
  album_name: 'Waves',
  album_image: 'https://usercontent.jamendo.com/?type=album&id=1&width=300',
  audio: 'https://prod-1.storage.jamendo.com/?trackid=1532771&format=mp31',
  license_ccurl: 'http://creativecommons.org/licenses/by-nc-sa/3.0/',
  shareurl: 'https://www.jamendo.com/track/1532771',
  releasedate: '2018-05-04',
  ...over,
});

describe('YouTube normalisation', () => {
  it('parses ISO 8601 durations', () => {
    expect(parseIsoDuration('PT4M22S')).toBe(262);
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('P0D')).toBe(0);
  });

  it('maps a Data API video to a valid official-embed track with no stream URL', () => {
    const t = normalizeYouTubeVideo(ytVideo());
    expect(validateTrack(t)).toEqual([]);
    expect(t.playbackType).toBe('youtube_embed');
    expect(t.streamUrl).toBeNull();
    expect(t.artist).toBe('Arijit Singh');
    expect(t.rights).toMatchObject({ streaming: true, download: false, sourceUrl: 'https://www.youtube.com/watch?v=Aa1Bb2Cc3Dd' });
    expect(isPlayable(t)).toBe(true);
  });

  it('marks non-embeddable, private and region-blocked videos as unplayable', () => {
    expect(normalizeYouTubeVideo(ytVideo({ status: { embeddable: false } })).playbackAvailability).toBe('not_embeddable');
    expect(normalizeYouTubeVideo(ytVideo({ status: { privacyStatus: 'private' } })).playbackAvailability).toBe('unavailable');
    const blocked = normalizeYouTubeVideo(ytVideo({ contentDetails: { regionRestriction: { blocked: ['IN'] } } }), { regionCode: 'IN' });
    expect(blocked.playbackAvailability).toBe('region_blocked');
    expect(isPlayable(blocked)).toBe(false);
    expect(validateTrack(blocked)).toEqual([]);
  });

  it('rejects malformed ids and parses links', () => {
    expect(normalizeYouTubeVideo({ id: 'bad' })).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=Aa1Bb2Cc3Dd&t=4')).toBe('Aa1Bb2Cc3Dd');
    expect(parseYouTubeUrl('https://youtu.be/Aa1Bb2Cc3Dd')).toBe('Aa1Bb2Cc3Dd');
    expect(parseYouTubeUrl('https://music.youtube.com/watch?v=Aa1Bb2Cc3Dd')).toBe('Aa1Bb2Cc3Dd');
    expect(parseYouTubeUrl('https://evil.example/watch?v=Aa1Bb2Cc3Dd')).toBeNull();
    expect(parseYouTubeUrl('javascript:alert(1)')).toBeNull();
  });

  it('maps an oEmbed answer for a pasted link', () => {
    const t = normalizeYouTubeOEmbed('Aa1Bb2Cc3Dd', { title: 'Song &amp; Dance', author_name: 'Label', thumbnail_url: 'https://i.ytimg.com/vi/Aa1Bb2Cc3Dd/hqdefault.jpg' });
    expect(t.title).toBe('Song & Dance');
    expect(validateTrack(t)).toEqual([]);
  });
});

describe('Jamendo normalisation', () => {
  it('reads Creative Commons licence names', () => {
    expect(licenseNameFromUrl('http://creativecommons.org/licenses/by-nc-sa/3.0/')).toBe('CC BY-NC-SA 3.0');
    expect(licenseNameFromUrl('https://creativecommons.org/licenses/by/4.0/')).toBe('CC BY 4.0');
    expect(licenseNameFromUrl('https://example.com')).toBeNull();
  });

  it('maps a track to direct audio with licence and attribution', () => {
    const t = normalizeJamendoTrack(jmItem());
    expect(validateTrack(t)).toEqual([]);
    expect(t.playbackType).toBe('direct_audio');
    expect(t.rights.licenseUrl).toBe('https://creativecommons.org/licenses/by-nc-sa/3.0/');
    expect(t.rights.attribution).toContain('Indie Artist');
    expect(t.rights.attribution).toContain('CC BY-NC-SA 3.0');
    expect(t.rights.commercialUse).toBe(false);
  });

  it('refuses to play without a licence or an https stream', () => {
    expect(isPlayable(normalizeJamendoTrack(jmItem({ license_ccurl: '' })))).toBe(false);
    expect(isPlayable(normalizeJamendoTrack(jmItem({ audio: 'http://insecure.example/a.mp3' })))).toBe(false);
  });
});

describe('smart source selection', () => {
  const song = { title: 'Tum Hi Ho', artistNames: ['Arijit Singh'], movieTitle: 'Aashiqui 2', durationSec: 262 };
  const yt = (over) => normalizeYouTubeVideo(ytVideo(over));

  it('tolerates spelling variants but not different songs', () => {
    expect(titleMatches('Tujhe Dekha To', 'Tujhe Dekha Toh Yeh Jana Sanam')).toBe(true);
    expect(titleMatches('Tum Hi Ho', 'Tum Se Hi')).toBe(false);
  });

  it('prefers the official Topic channel recording', () => {
    const r = selectSource(song, [
      yt({ id: 'Lbl00000001', snippet: { title: 'Tum Hi Ho | Aashiqui 2 | Arijit Singh', channelTitle: 'T-Series' } }),
      yt({ id: 'Topic000001' }),
    ]);
    expect(r.status).toBe('resolved');
    expect(r.source.providerTrackId).toBe('Topic000001');
    expect(r.why).toMatch(/Topic/);
  });

  it('accepts a label channel only when the title names the artist or film', () => {
    const label = yt({ id: 'Lbl00000001', snippet: { title: 'Full Video: Tum Hi Ho | Aashiqui 2', channelTitle: 'T-Series' } });
    expect(selectSource(song, [label]).status).toBe('resolved');
    const vague = yt({ id: 'Lbl00000002', snippet: { title: 'Tum Hi Ho', channelTitle: 'T-Series' } });
    expect(selectSource(song, [vague]).status).toBe('unavailable');
  });

  it('never substitutes covers, karaoke, remixes, jukeboxes, other songs or unknown uploaders', () => {
    const r = selectSource(song, [
      yt({ id: 'Cover000001', snippet: { title: 'Tum Hi Ho (Cover) Arijit Singh', channelTitle: 'Arijit Singh' } }),
      yt({ id: 'Karaoke0001', snippet: { title: 'Tum Hi Ho Karaoke', channelTitle: 'Arijit Singh - Topic' } }),
      yt({ id: 'Remix000001', snippet: { title: 'Tum Hi Ho Remix', channelTitle: 'Arijit Singh - Topic' } }),
      yt({ id: 'Jukebox0001', snippet: { title: 'Tum Hi Ho Jukebox', channelTitle: 'Arijit Singh - Topic' }, contentDetails: { duration: 'PT45M' } }),
      yt({ id: 'Other000001', snippet: { title: 'Chahun Main Ya Naa', channelTitle: 'Arijit Singh - Topic' } }),
      yt({ id: 'Random00001', snippet: { title: 'Tum Hi Ho Arijit Singh', channelTitle: 'Best Songs 4U' } }),
    ]);
    expect(r).toMatchObject({ status: 'unavailable', reason: 'no_authorized_match', considered: 6 });
  });

  it('treats only the artist’s own channel as theirs, never fan channels that use the name', () => {
    for (const channelTitle of ['Arijit Singh Hits', 'Arijit Singh fans', 'Best Of Arijit Singh', 'Arijit Singh Songs']) {
      expect(selectSource(song, [yt({ id: 'FanChan0001', snippet: { title: 'Tum Hi Ho', channelTitle } })]).status).toBe('unavailable');
    }
    for (const channelTitle of ['Arijit Singh', 'Arijit Singh Official', 'ArijitSinghVEVO']) {
      expect(selectSource(song, [yt({ id: 'OwnChan0001', snippet: { title: 'Tum Hi Ho', channelTitle } })]).status).toBe('resolved');
    }
  });

  it('accepts the composer’s Topic channel and ignores a leading "The" in names', () => {
    const soundtrack = { title: 'Barso Re', artistNames: ['Shreya Ghoshal', 'Uday Mazumdar'], composerNames: ['A. R. Rahman'], movieTitle: 'Guru', durationSec: 0 };
    const r = selectSource(soundtrack, [yt({ id: 'Compose0001', snippet: { title: 'Barso Re (From "Guru")', channelTitle: 'A. R. Rahman - Topic' } })]);
    expect(r.status).toBe('resolved');
    expect(r.why).toMatch(/composer/);
    const jazz = { title: 'Take Five', artistNames: ['The Dave Brubeck Quartet'], movieTitle: null, durationSec: 0 };
    expect(selectSource(jazz, [yt({ id: 'TheBand0001', snippet: { title: 'Take Five', channelTitle: 'Dave Brubeck Quartet - Topic' } })]).status).toBe('resolved');
  });

  it('refuses club mixes, sad versions, re-recordings, clips and dubs into another language', () => {
    const telugu = { title: 'Srivalli', artistNames: ['Sid Sriram'], movieTitle: 'Pushpa', durationSec: 0, language: 'telugu' };
    expect(selectSource(telugu, [yt({ id: 'Dubbed00001', snippet: { title: 'Srivalli (Malayalam) | Pushpa', channelTitle: 'Aditya Music' } })]).status).toBe('unavailable');
    expect(selectSource(telugu, [yt({ id: 'Telugu00001', snippet: { title: 'Srivalli (Telugu) | Pushpa', channelTitle: 'Aditya Music' } })]).status).toBe('resolved');
    for (const title of ['Tum Hi Ho (Club Mix)', 'Tum Hi Ho (Sad Version)', "Tum Hi Ho (Arijit Singh's Version)".replace('Arijit Singh', 'Taylor'), 'Tum Hi Ho | Trending Version | 1 Min Music Video', 'Tum Hi Ho (132 BPM)']) {
      expect(selectSource(song, [yt({ id: 'Version0001', snippet: { title, channelTitle: 'Arijit Singh - Topic' } })]).status).toBe('unavailable');
    }
  });

  it('skips sources that cannot be played here', () => {
    const r = selectSource(song, [yt({ id: 'NoEmbed0001', status: { embeddable: false } })]);
    expect(r.status).toBe('unavailable');
  });

  it('uses a Jamendo recording only from the same artist, and prefers it on a tie', () => {
    const indie = { title: 'Ocean Drive', artistNames: ['Indie Artist'], movieTitle: null, durationSec: 245 };
    const jam = normalizeJamendoTrack(jmItem());
    expect(selectSource(indie, [jam]).source.playbackType).toBe('direct_audio');
    const stranger = normalizeJamendoTrack(jmItem({ artist_name: 'Someone Else' }));
    expect(selectSource(indie, [stranger]).status).toBe('unavailable');
  });

  it('open search keeps only official uploads of ordinary song length', () => {
    const up = (channelTitle, title = 'Lover', duration = 'PT3M30S') => yt({ id: 'Open0000001', snippet: { title, channelTitle }, contentDetails: { duration } });
    for (const ch of ['Diljit Dosanjh - Topic', 'TaylorSwiftVEVO', 'Speed Records', 'T-Series Apna Punjab', 'Geet MP3', 'Saregama Music']) {
      expect(isOfficialUpload(up(ch), 'lover diljit'), ch).toBe(true);
    }
    for (const ch of ['Diljit Dosanjh Fans', 'Punjabi Hits 2026', 'Lyrics Vibes', '']) {
      expect(isOfficialUpload(up(ch), 'lover diljit'), ch).toBe(false);
    }
    expect(isOfficialUpload(up('Speed Records', 'Lover (Slowed + Reverb)'), 'lover')).toBe(false);
    expect(isOfficialUpload(up('Speed Records', 'Lover (Slowed + Reverb)'), 'lover slowed reverb')).toBe(true);
    expect(isOfficialUpload(up('Speed Records', 'Lover', 'PT45S'), 'lover')).toBe(false); // a short
    expect(isOfficialUpload(up('Speed Records', 'Top Punjabi Songs', 'PT1H2M'), 'punjabi')).toBe(false); // a jukebox
    expect(isOfficialUpload(yt({ id: 'NoEmbed0002', snippet: { channelTitle: 'Speed Records' }, status: { embeddable: false } }), 'x')).toBe(false);
  });

  it('builds a focused search query', () => {
    expect(sourceQuery(song)).toBe('Tum Hi Ho Arijit Singh Aashiqui 2');
  });
});

describe('external tracks in the catalogue', () => {
  it('resolve by id but stay out of editorial lists and search', () => {
    const engine = createMusicEngine();
    const t = normalizeYouTubeVideo(ytVideo({ id: 'Ext00000001', snippet: { title: 'Totally New Song' } }));
    const before = engine.catalogue.allTracks().length;
    expect(engine.catalogue.registerExternalTracks([t, { id: 'broken' }])).toEqual(['youtube:Ext00000001']);
    expect(engine.catalogue.getTrack('youtube:Ext00000001').title).toBe('Totally New Song');
    expect(engine.catalogue.allTracks().length).toBe(before);
    expect(engine.search('Totally New Song').trackIds).not.toContain('youtube:Ext00000001');
  });
});

describe('keyless official uploads (Wikidata pointers, strict matcher)', () => {
  it('reads video ids only from items titled as the song, skipping deprecated ones', async () => {
    const { wikidataSearchIds, wikidataVideoIds } = await import('../src/providers/wikidata.js');
    expect(wikidataSearchIds({ search: [{ id: 'Q5' }, { id: 'x' }, { id: 'Q6' }] })).toEqual(['Q5', 'Q6']);
    const entities = {
      entities: {
        Q5: { labels: { en: { value: 'Pasoori' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: '5Eqb_-j3FDA' } } }, { rank: 'deprecated', mainsnak: { datavalue: { value: 'zzzzzzzzzzz' } } }] } },
        Q6: { labels: { en: { value: 'Dabangg' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'aaaaaaaaaaa' } } }] } },
        Q7: { labels: { en: { value: 'Pasoori' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'not an id!' } } }] } },
      },
    };
    expect(wikidataVideoIds(entities, { title: 'Pasoori' })).toEqual(['5Eqb_-j3FDA']);
    // Apple says "Munni Badnaam", Wikidata "Munni Badnaam Hui": one title containing the other is
    // enough to CHECK the video; the strict matcher still decides whether it can play.
    const munni = { entities: { Q8: { labels: { en: { value: 'Munni Badnaam Hui' } }, claims: { P1651: [{ mainsnak: { datavalue: { value: 'Jn5hsfbhWx4' } } }] } } } };
    expect(wikidataVideoIds(munni, { title: 'Munni Badnaam' })).toEqual(['Jn5hsfbhWx4']);
  });

  it('accepts Coke Studio’s own channel by its exact name only', async () => {
    const { scoreCandidate } = await import('../src/playback/selectSource.js');
    const { normalizeYouTubeOEmbed } = await import('../src/providers/youtube.js');
    const song = { title: 'Pasoori', artistNames: ['Ali Sethi', 'Shae Gill'] };
    const upload = (author) => normalizeYouTubeOEmbed('5Eqb_-j3FDA', { title: 'Coke Studio | Season 14 | Pasoori | Ali Sethi x Shae Gill', author_name: author });
    expect(scoreCandidate(song, upload('Coke Studio Pakistan'))?.why).toMatch(/official label channel/);
    expect(scoreCandidate(song, upload('Coke Studio Pakistan Hits'))).toBeNull();
    expect(scoreCandidate(song, upload('Coke Studio Fans'))).toBeNull();
  });
});
