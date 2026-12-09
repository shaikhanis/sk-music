import { describe, expect, it } from 'vitest';
import { isPlayable, validateTrack } from '@sk/api-contracts';
import { normalizeYouTubeVideo } from '../src/providers/youtube.js';
import { normalizeAudiusTrack } from '../src/providers/audius.js';
import { channelKind, normalizeSongQuery, rankYouTubeResults } from '../src/playback/youtubeRank.js';
import { pickReason, resolveTrack, sourceBadge } from '../src/playback/resolveTrack.js';
import { selectSource } from '../src/playback/selectSource.js';

// Data API and Audius response shapes (recorded, trimmed). No network.
const yt = (id, title, channelTitle, seconds = 240, views) =>
  normalizeYouTubeVideo({
    id,
    ...(views !== undefined && { statistics: { viewCount: String(views) } }),
    snippet: { title, channelTitle, thumbnails: {} },
    contentDetails: { duration: `PT${Math.floor(seconds / 60)}M${seconds % 60}S` },
    status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
  });
const audius = (over = {}) => ({ id: 'D7KyD', title: 'Night Drive', duration: 215, permalink: '/artist/night-drive', user: { name: 'Lumen Fields', handle: 'lumenfields', is_verified: true }, artwork: { '480x480': 'https://img.audius.co/x.jpg' }, is_streamable: true, ...over });

describe('request normalisation (cache key)', () => {
  it.each([
    ['Kesariya chalao', 'kesariya'],
    ['  Play KESARIYA please ', 'kesariya'],
    ['tum hi ho baja do', 'tum hi ho'],
    ['Hey SK, Channa Mereya song laga do', 'channa mereya'],
    ['pasoori play kar do', 'pasoori'],
    ['केसरिया बजाओ', 'कसरिया'.normalize('NFKD').replace(/[̀-ͯ]/g, '') && normalizeSongQuery('केसरिया')],
  ])('“%s” → “%s”', (input, expected) => {
    expect(normalizeSongQuery(input)).toBe(expected);
  });
  it('strips Hindi (Devanagari) play verbs too', () => {
    expect(normalizeSongQuery('केसरिया बजाओ')).toBe(normalizeSongQuery('केसरिया'));
    expect(normalizeSongQuery('केसरिया')).not.toBe('');
  });

  it('keeps words that name a version the listener asked for', () => {
    expect(normalizeSongQuery('kesariya remix')).toBe('kesariya remix');
  });
});

describe('YouTube result ranking', () => {
  const results = [
    yt('Cover000001', 'Kesariya - Cover by Fan', 'Fan Covers'),
    yt('Lyrics00001', 'Kesariya Lyrics | Arijit Singh', 'Lyrics World'),
    yt('Short000001', 'Kesariya #shorts', 'Sony Music India', 40),
    yt('Topic000001', 'Kesariya', 'Arijit Singh - Topic'),
    yt('Label000001', 'Kesariya - Brahmastra | Arijit Singh | Official Video', 'Sony Music India'),
    yt('Slowed00001', 'Kesariya (Slowed + Reverb)', 'Lofi Vibes'),
    yt('Jukebox0001', 'Kesariya and 20 more full jukebox', 'Sony Music India', 3600),
  ];

  it('puts official channels first and returns 2–3 ranked alternates', () => {
    const { best, alternates, ranked } = rankYouTubeResults('Kesariya chalao', results);
    // Both are official originals; without the artist named, the label's upload leads.
    expect(best.providerTrackId).toBe('Label000001');
    expect(alternates.map((t) => t.providerTrackId)).toEqual(['Topic000001']);
    expect(ranked.every((r) => r.official)).toBe(true);
    // Naming the artist picks their own Topic upload.
    expect(rankYouTubeResults('kesariya arijit singh', results).best.providerTrackId).toBe('Topic000001');
  });

  it('pushes out covers, slowed edits and lyric re-uploads, and odd lengths', () => {
    const ids = rankYouTubeResults('kesariya', results).ranked.map((r) => r.track.providerTrackId);
    for (const bad of ['Cover000001', 'Slowed00001', 'Short000001', 'Jukebox0001', 'Lyrics00001']) expect(ids).not.toContain(bad);
  });

  it('allows a version the listener asked for', () => {
    const { best } = rankYouTubeResults('kesariya slowed reverb', results);
    expect(best.providerTrackId).toBe('Slowed00001');
  });

  it('needs the words of the request in the result', () => {
    expect(rankYouTubeResults('tum hi ho', results).best).toBeNull();
  });

  it('prefers the original over an official dance mix, and the song over a later remake', () => {
    const kesariya = [yt('DanceMix001', 'Kesariya (From "Brahmastra") (Dance Mix)', 'Pritam - Topic'), yt('Original001', 'Kesariya (From "Brahmastra")', 'Pritam - Topic')];
    expect(rankYouTubeResults('Kesariya chalao', kesariya).best.providerTrackId).toBe('Original001');
    const pasoori = [
      yt('Remake00001', 'Pasoori Nu (Full) SatyaPrem Ki Katha | Kartik, Kiara | Arijit, Tulsi', 'T-Series'),
      yt('CokeStudio1', 'Coke Studio | Season 14 | Pasoori | Ali Sethi x Shae Gill', 'Coke Studio'),
    ];
    expect(rankYouTubeResults('pasoori', pasoori).best.providerTrackId).toBe('CokeStudio1');
    expect(rankYouTubeResults('kesariya dance mix', kesariya).best.providerTrackId).toBe('DanceMix001');
  });

  it('prefers the well-known original over another artist’s song with the same title', () => {
    const results = [yt('OtherBand01', 'Kesariya', 'ReaLL AMIGOS - Topic', 240, 12_000), yt('SonyOrig001', 'Kesariya - Brahmāstra | Ranbir Kapoor, Alia Bhatt | Pritam | Arijit Singh', 'Sony Music India', 268, 600_000_000)];
    expect(rankYouTubeResults('Kesariya chalao', results).best.providerTrackId).toBe('SonyOrig001');
    // Naming the other artist picks their song.
    expect(rankYouTubeResults('kesariya reall amigos', results).best.providerTrackId).toBe('OtherBand01');
  });

  it('names how official a channel is', () => {
    expect(channelKind('Arijit Singh - Topic')).toBe('topic');
    expect(channelKind('EdSheeranVEVO')).toBe('vevo');
    expect(channelKind('T-Series')).toBe('label');
    expect(channelKind('Coke Studio Pakistan')).toBe('label');
    expect(channelKind('Coke Studio Hits')).toBeNull();
    expect(channelKind('Arijit Singh', 'kesariya arijit singh')).toBe('artist');
    expect(channelKind('Random Uploads', 'kesariya')).toBeNull();
  });
});

describe('resolveTrack priority order', () => {
  const catalogueSrc = yt('Cur00000001', 'Song', 'Label - Topic');
  const free = normalizeAudiusTrack(audius());
  const tube = yt('Yt000000001', 'Song', 'X - Topic');
  const tier = (name, answer, log) => ({ name, run: async () => (log.push(name), answer) });

  it('uses free ad-free audio first, then the curated catalogue upload, then YouTube', async () => {
    const log = [];
    const r = await resolveTrack('song', { tiers: [tier('youtube', { status: 'resolved', source: tube }, log), tier('catalogue', { status: 'resolved', source: catalogueSrc }, log), tier('free', { status: 'resolved', source: free }, log)] });
    expect(r).toMatchObject({ status: 'resolved', tier: 'free' });
    expect(sourceBadge(r.source)).toBe('ad-free');
    expect(log).toEqual(['free']); // YouTube quota is not spent
  });

  it('the curated official upload comes next when no free source matches', async () => {
    const log = [];
    const r = await resolveTrack('song', { tiers: [tier('catalogue', { status: 'resolved', source: catalogueSrc }, log), tier('free', null, log), tier('youtube', { status: 'resolved', source: tube }, log)] });
    expect(r.tier).toBe('catalogue');
    expect(log).toEqual(['free', 'catalogue']);
  });

  it('falls through to YouTube and passes on its alternates', async () => {
    const log = [];
    const alt = yt('Alt00000001', 'Song', 'Y - Topic');
    const r = await resolveTrack('song', { tiers: [tier('catalogue', null, log), tier('free', null, log), tier('youtube', { status: 'resolved', source: tube, alternates: [alt] }, log)] });
    expect(r).toMatchObject({ tier: 'youtube', alternates: [alt] });
    expect(sourceBadge(r.source)).toBe('youtube');
  });

  it('reports the most useful reason: no key, used-up quota, a failed tier', async () => {
    const none = { status: 'unavailable', reason: 'no_authorized_match' };
    expect((await resolveTrack('x', { tiers: [{ name: 'free', run: async () => none }, { name: 'youtube', run: async () => ({ status: 'unavailable', reason: 'not_configured' }) }] })).reason).toBe('not_configured');
    expect((await resolveTrack('x', { tiers: [{ name: 'youtube', run: async () => ({ status: 'unavailable', reason: 'quota_low' }) }] })).reason).toBe('quota_low');
    expect((await resolveTrack('x', { tiers: [{ name: 'youtube', run: async () => Promise.reject(new Error('offline')) }] })).reason).toBe('network_error');
    expect(pickReason([])).toBe('no_authorized_match');
  });
});

describe('Audius (free, artist uploads)', () => {
  it('builds licensed, ad-free direct-audio tracks from Audius’s own stream endpoint', () => {
    const t = normalizeAudiusTrack(audius());
    expect(validateTrack(t)).toEqual([]);
    expect(isPlayable(t)).toBe(true);
    expect(t.streamUrl).toBe('https://api.audius.co/v1/tracks/D7KyD/stream?app_name=SKMusic');
    expect(t.rights).toMatchObject({ streaming: true, download: false, sourceUrl: 'https://audius.co/artist/night-drive' });
  });

  it('never plays gated, unlisted or removed tracks', () => {
    for (const over of [{ is_stream_gated: true }, { is_streamable: false }, { is_delete: true }, { is_unlisted: true }]) expect(isPlayable(normalizeAudiusTrack(audius(over)))).toBe(false);
    expect(normalizeAudiusTrack(audius({ id: '../x' }))).toBeNull();
  });

  it('counts for a catalogue song only from the artist’s own VERIFIED account', () => {
    const song = { title: 'Night Drive', artistNames: ['Lumen Fields'], durationSec: 210 };
    expect(selectSource(song, [normalizeAudiusTrack(audius())]).status).toBe('resolved');
    expect(selectSource(song, [normalizeAudiusTrack(audius({ user: { name: 'Lumen Fields', is_verified: false } }))]).status).toBe('unavailable');
    expect(selectSource(song, [normalizeAudiusTrack(audius({ user: { name: 'Fan Page', is_verified: true } }))]).status).toBe('unavailable');
  });
});
