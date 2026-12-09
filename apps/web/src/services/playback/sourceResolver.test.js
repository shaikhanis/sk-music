import { describe, expect, it, vi } from 'vitest';
import { normalizeJamendoTrack, normalizeYouTubeOEmbed, normalizeYouTubeVideo } from '@sk/music-engine';
import { createAppStore } from '../../app/store.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { catalogue } from '../engine.js';
import { createSourceResolver, PREVIEW_WHY } from './sourceResolver.js';

// One catalogue song gets a curated official upload in these tests; the real list is data.
const CURATED = { trackId: 'tum-hi-ho', videoId: 'Cur00000001' };
vi.mock('@sk/music-engine/playback/officialVideos', () => ({
  OFFICIAL_VIDEOS: {},
  officialVideoFor: (id) => (id === 'tum-hi-ho' ? 'Cur00000001' : null),
}));

// Data API response shapes for the selection logic; the fake API below is never a network call.
const song = catalogue.getTrack('lag-ja-gale');
const artist = catalogue.names(song.artistIds)[0];
const video = (id, title, channelTitle) =>
  normalizeYouTubeVideo({
    id,
    snippet: { title, channelTitle, channelId: `UC-${id}`, thumbnails: {} },
    contentDetails: { duration: `PT${Math.floor(song.durationSec / 60)}M${song.durationSec % 60}S` },
    status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
  });

function setup({ providers = { youtube: { search: true }, jamendo: { search: false } }, youtube = { ok: true, data: [] }, jamendo = { ok: true, data: [] }, lookup, official } = {}) {
  const store = createAppStore({ persist: false });
  const calls = { providers: 0, youtube: 0, lookups: [], official: [] };
  const api = {
    providers: async () => {
      calls.providers += 1;
      return providers;
    },
    searchYouTube: async () => {
      calls.youtube += 1;
      return youtube;
    },
    searchJamendo: async () => jamendo,
    ...(official && {
      officialYouTube: async (title) => {
        calls.official.push(title);
        return official(title);
      },
    }),
    ...(lookup && {
      lookupYouTube: async (id) => {
        calls.lookups.push(id);
        return lookup(id);
      },
    }),
  };
  const resolver = createSourceResolver({ api, catalogue, getState: store.getState, dispatch: store.dispatch });
  return { store, resolver, calls };
}

/**
 * When no full-length source can play, a song with an Apple preview of the same recording falls
 * back to it: a separate direct-audio source, marked as a preview, with the reason in `why`.
 */
const previewOf = (track, reason) => ({
  status: 'resolved',
  source: expect.objectContaining({ id: expect.stringMatching(/^itunes-preview:/), playbackType: 'direct_audio', isPreview: true, title: track.title }),
  why: PREVIEW_WHY[reason],
  tier: 'preview',
});
// A catalogue song Apple had no match for: nothing to fall back to.
const bare = catalogue.allTracks().find((t) => !t.preview && t.id !== CURATED.trackId);
const noProviders = { youtube: { search: false }, jamendo: { search: false } };

describe('source resolver', () => {
  it('reports "not configured" when no provider has credentials and there is no preview', async () => {
    const { resolver } = setup({ providers: noProviders });
    expect(bare).toBeTruthy();
    expect(await resolver.resolve(bare.id)).toEqual({ status: 'unavailable', reason: 'not_configured' });
  });

  it('falls back to Apple’s labelled preview of the same recording when no full source exists', async () => {
    const { resolver } = setup({ providers: noProviders });
    expect(song.preview?.url).toMatch(/^https:\/\/audio-ssl\.itunes\.apple\.com\//);
    expect(await resolver.resolve(song.id)).toEqual(previewOf(song, 'not_configured'));
  });

  it('is unavailable instead of a preview when the listener turned previews off', async () => {
    const { resolver, store } = setup({ providers: noProviders });
    store.dispatch(settingsActions.updateSettings({ allowPreviews: false }));
    expect(await resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'not_configured' });
  });

  it('plays the full song from YouTube, never the preview, when YouTube has the official upload', async () => {
    const official = video('Res00000010', song.title, `${artist} - Topic`);
    const { resolver } = setup({ youtube: { ok: true, data: [official] } });
    const full = await resolver.resolve(song.id);
    expect(full).toMatchObject({ status: 'resolved', tier: 'youtube', source: { playbackType: 'youtube_embed', providerTrackId: 'Res00000010' } });
    expect(full.source.isPreview).toBeFalsy();
  });

  it('chooses the official Topic upload and caches the decision', async () => {
    const official = video('Res00000001', song.title, `${artist} - Topic`);
    const cover = video('Res00000002', `${song.title} (Cover)`, 'Some Cover Channel');
    const { resolver, store, calls } = setup({ youtube: { ok: true, data: [cover, official] } });
    const r = await resolver.resolve(song.id);
    expect(r.status).toBe('resolved');
    expect(r.source.providerTrackId).toBe('Res00000001');
    expect(store.getState().streams.resolutions[song.id]).toMatchObject({ status: 'resolved', sourceId: official.id });
    await resolver.resolve(song.id);
    expect(calls.youtube).toBe(1);
  });

  it('"Try again" looks up a remembered failure again instead of repeating it', async () => {
    const results = { ok: true, data: [video('Res00000005', `${song.title} (Cover)`, 'Some Cover Channel')] };
    const { resolver, store, calls } = setup({ youtube: results });
    expect((await resolver.resolve(song.id)).why).toBe(PREVIEW_WHY.no_authorized_match);
    expect(store.getState().streams.resolutions[song.id]).toMatchObject({ status: 'unavailable', reason: 'no_authorized_match' });
    // The official upload appears (or a YouTube key is added) after the failure was remembered.
    results.data = [video('Res00000006', song.title, `${artist} - Topic`)];
    await resolver.resolve(song.id);
    expect(calls.youtube).toBe(1); // an ordinary play still uses the remembered answer
    const r = await resolver.resolve(song.id, { fresh: true });
    expect(calls.youtube).toBe(2);
    expect(r.status).toBe('resolved');
    expect(r.source.providerTrackId).toBe('Res00000006');
  });

  it('never substitutes a different recording', async () => {
    const { resolver } = setup({ youtube: { ok: true, data: [video('Res00000003', `${song.title} karaoke`, 'Karaoke World'), video('Res00000004', 'Completely Different Song', `${artist} - Topic`)] } });
    expect(await resolver.resolve(song.id)).toEqual(previewOf(song, 'no_authorized_match'));
  });

  it('maps a used-up quota to a clear reason', async () => {
    const { resolver } = setup({ youtube: { ok: false, error: { code: 'quota_exceeded' } } });
    expect(await resolver.resolve(song.id)).toEqual(previewOf(song, 'quota_exceeded'));
  });

  it('respects the listener turning the YouTube player off', async () => {
    const { resolver, store } = setup({ youtube: { ok: true, data: [video('Res00000005', song.title, `${artist} - Topic`)] } });
    store.dispatch(settingsActions.updateSettings({ allowYouTube: false }));
    expect(await resolver.resolve(song.id)).toEqual(previewOf(song, 'youtube_disabled'));
  });
});

describe('curated official uploads', () => {
  const curatedSong = catalogue.getTrack(CURATED.trackId);
  const curatedArtist = catalogue.names(curatedSong.artistIds)[0];
  const topic = `${curatedArtist} - Topic`;
  const noSearch = { youtube: { search: false }, jamendo: { search: false } };
  const oembed = (title, author) => ({ ok: true, data: normalizeYouTubeOEmbed(CURATED.videoId, { title, author_name: author, thumbnail_url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' }) });

  it('plays the curated official upload without any search API key', async () => {
    const { resolver, store, calls } = setup({ providers: noSearch, lookup: () => oembed(curatedSong.title, topic) });
    const r = await resolver.resolve(CURATED.trackId);
    expect(r.status).toBe('resolved');
    expect(r.tier).toBe('catalogue');
    expect(r.source.providerTrackId).toBe(CURATED.videoId);
    expect(r.source.playbackType).toBe('youtube_embed');
    expect(r.why).toMatch(/Topic/);
    expect(calls.lookups).toEqual([CURATED.videoId]);
    expect(calls.youtube).toBe(0);
    expect(store.getState().streams.resolutions[CURATED.trackId]).toMatchObject({ status: 'resolved' });
  });

  it('checks the upload again: a removed or blocked video is not used', async () => {
    const { resolver } = setup({ providers: noSearch, lookup: () => ({ ok: false, error: { code: 'not_embeddable' } }) });
    expect(await resolver.resolve(CURATED.trackId)).toEqual(previewOf(curatedSong, 'not_configured'));
  });

  it('still plays the verified upload when the check cannot run right now', async () => {
    for (const lookup of [() => ({ ok: false, error: { code: 'rate_limited' } }), () => ({ ok: false, error: { code: 'network_error' } }), () => Promise.reject(new Error('offline'))]) {
      const { resolver } = setup({ providers: noSearch, lookup });
      const r = await resolver.resolve(CURATED.trackId);
      expect(r.status).toBe('resolved');
      expect(r.source.providerTrackId).toBe(CURATED.videoId);
      expect(r.source.playbackType).toBe('youtube_embed');
      expect(r.source.title).toBe(curatedSong.title);
    }
  });

  it('refuses the video if it is no longer official or is another version', async () => {
    const cases = [
      [curatedSong.title, 'Random Reuploads'],
      [`${curatedSong.title} (Lofi Remix)`, topic],
      ['Some Other Song', topic],
    ];
    for (const [title, author] of cases) {
      const { resolver } = setup({ providers: noSearch, lookup: () => oembed(title, author) });
      expect(await resolver.resolve(CURATED.trackId)).toEqual(previewOf(curatedSong, 'not_configured'));
    }
  });

  it('falls back to search when the curated upload is gone', async () => {
    const official = normalizeYouTubeVideo({
      id: 'Res00000009',
      snippet: { title: curatedSong.title, channelTitle: topic, channelId: 'UC-x', thumbnails: {} },
      contentDetails: { duration: `PT${curatedSong.durationSec}S` },
      status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
    });
    const { resolver, calls } = setup({ youtube: { ok: true, data: [official] }, lookup: () => ({ ok: false, error: { code: 'not_found' } }) });
    const r = await resolver.resolve(CURATED.trackId);
    expect(r.status).toBe('resolved');
    expect(r.source.providerTrackId).toBe('Res00000009');
    expect(calls.youtube).toBe(1);
  });

  it('respects the YouTube player being turned off', async () => {
    const { resolver, store, calls } = setup({ providers: noSearch, lookup: () => oembed(curatedSong.title, topic) });
    store.dispatch(settingsActions.updateSettings({ allowYouTube: false }));
    expect(await resolver.resolve(CURATED.trackId)).toEqual(previewOf(curatedSong, 'youtube_disabled'));
    expect(calls.lookups).toEqual([]);
  });
});

// The keyless lookup's answers (Wikidata-recorded ids, checked by oEmbed): recorded shapes, mocked.
const oembed = (id, title, author) => normalizeYouTubeOEmbed(id, { title, author_name: author, thumbnail_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });

describe('full songs before previews', () => {
  it('plays an official upload that Wikidata records, without a YouTube API key', async () => {
    const official = () => ({ ok: true, data: [oembed('Wiki0000001', `${song.title} (Official Audio)`, `${artist} - Topic`)] });
    const { resolver, calls } = setup({ providers: noProviders, official });
    const r = await resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', source: { id: 'youtube:Wiki0000001', playbackType: 'youtube_embed' } });
    expect(r.why).toMatch(/topic/i);
    expect(calls.official).toEqual([song.title]);
  });

  it('refuses a fan upload or a cover found that way, and plays the labelled preview instead', async () => {
    const official = () => ({ ok: true, data: [oembed('Fan00000001', `${song.title} | ${artist}`, 'Old Songs Forever'), oembed('Cov00000001', `${song.title} cover`, `${artist} - Topic`)] });
    const { resolver } = setup({ providers: noProviders, official });
    expect(await resolver.resolve(song.id)).toEqual(previewOf(song, 'not_configured'));
  });

  it('plays a full-length Jamendo recording by the same artist (licensed audio)', async () => {
    const track = normalizeJamendoTrack({
      id: 555,
      name: song.title,
      artist_name: artist,
      duration: song.durationSec,
      audio: 'https://prod-1.storage.jamendo.com/?trackid=555&format=mp31',
      license_ccurl: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
    });
    expect(track).toBeTruthy();
    const { resolver } = setup({ providers: { youtube: { search: false }, jamendo: { search: true } }, jamendo: { ok: true, data: [track] } });
    const r = await resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', source: { provider: 'jamendo', playbackType: 'direct_audio' } });
    expect(r.source.isPreview).toBeFalsy();
  });

  it('plays the preview straight away, labelled, only when nothing full-length exists', async () => {
    const { resolver } = setup({ providers: noProviders });
    const r = await resolver.resolve(song.id);
    expect(r).toEqual(previewOf(song, 'not_configured'));
    expect(r.source.isPreview).toBe(true);
  });

  it('a song with neither a full source nor a preview is simply unavailable', async () => {
    const { resolver } = setup({ providers: noProviders });
    expect(await resolver.resolve(bare.id)).toEqual({ status: 'unavailable', reason: 'not_configured' });
  });
});

describe('free licensed audio before YouTube', () => {
  const free = (over = {}) => ({
    id: 'audius:Free1',
    title: song.title,
    artist,
    artistIds: [],
    album: null,
    artwork: null,
    duration: song.durationSec,
    durationSec: song.durationSec,
    year: null,
    genres: [],
    moods: [],
    provider: 'audius',
    providerTrackId: 'Free1',
    playbackType: 'direct_audio',
    playbackAvailability: 'available',
    streamUrl: 'https://api.audius.co/v1/tracks/Free1/stream?app_name=SKMusic',
    rights: { streaming: true, download: false, commercialUse: false, license: 'Audius', licenseUrl: 'https://audius.co', attribution: `${artist} on Audius`, sourceUrl: 'https://audius.co' },
    sourceMeta: { channelTitle: artist, verified: true, ...over },
  });

  it('plays the artist’s verified Audius upload without spending a YouTube search', async () => {
    const s2 = setupWithAudius([free()]);
    const r = await s2.resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', tier: 'free' });
    expect(r.source.provider).toBe('audius');
    expect(s2.calls.youtube).toBe(0);
  });

  it('ignores an unverified Audius upload and goes on to YouTube', async () => {
    const s2 = setupWithAudius([free({ verified: false })]);
    const r = await s2.resolver.resolve(song.id);
    expect(s2.calls.youtube).toBe(1);
    expect(r.source?.provider).not.toBe('audius');
  });

  it('without a YouTube key and no free match, the reason is "not configured"', async () => {
    const s2 = setupWithAudius([], { youtube: { search: false }, jamendo: { search: false }, audius: { search: true } });
    s2.store.dispatch(settingsActions.updateSettings({ allowPreviews: false }));
    expect(await s2.resolver.resolve(song.id)).toEqual({ status: 'unavailable', reason: 'not_configured' });
  });
});

function setupWithAudius(audiusTracks, providers = { youtube: { search: true }, jamendo: { search: false }, audius: { search: true } }) {
  const base = setup({ providers });
  const calls = { youtube: 0 };
  const api = {
    providers: async () => providers,
    searchYouTube: async () => {
      calls.youtube += 1;
      return { ok: true, data: [] };
    },
    searchJamendo: async () => ({ ok: true, data: [] }),
    searchAudius: async () => ({ ok: true, data: audiusTracks }),
  };
  const resolver = createSourceResolver({ api, catalogue, getState: base.store.getState, dispatch: base.store.dispatch });
  return { resolver, calls, store: base.store };
}

describe('resolution order: free → YouTube → preview', () => {
  const free = {
    id: 'audius:Order1',
    title: song.title,
    artist,
    artistIds: [],
    album: null,
    artwork: null,
    duration: song.durationSec,
    durationSec: song.durationSec,
    year: null,
    genres: [],
    moods: [],
    provider: 'audius',
    providerTrackId: 'Order1',
    playbackType: 'direct_audio',
    playbackAvailability: 'available',
    streamUrl: 'https://api.audius.co/v1/tracks/Order1/stream?app_name=SKMusic',
    rights: { streaming: true, download: false, commercialUse: false, license: 'Audius', licenseUrl: 'https://audius.co', attribution: `${artist} on Audius`, sourceUrl: 'https://audius.co' },
    sourceMeta: { channelTitle: artist, verified: true },
  };
  const providers = { youtube: { search: true }, jamendo: { search: false }, audius: { search: true } };

  function apiWith({ audius = [], youtube = { ok: true, data: [] }, resolveYouTube = null, slowFree = false, archive = null, audiusDown = false } = {}) {
    const calls = { youtube: 0, resolve: 0, audius: 0, archive: 0 };
    return {
      calls,
      api: {
        providers: async () => providers,
        searchYouTube: async () => {
          calls.youtube += 1;
          return youtube;
        },
        searchJamendo: async () => ({ ok: true, data: [] }),
        searchAudius: async () => {
          calls.audius += 1;
          if (slowFree) await new Promise((r) => setTimeout(r, 200));
          if (audiusDown) return { ok: false, error: { code: 'upstream_timeout' } };
          return { ok: true, data: audius };
        },
        ...(resolveYouTube && {
          resolveYouTube: async (...args) => {
            calls.resolve += 1;
            return resolveYouTube(...args);
          },
        }),
        ...(archive && {
          searchArchive: async () => {
            calls.archive += 1;
            return { ok: true, data: { items: archive.items } };
          },
          archiveRelease: async () => ({ ok: true, data: { tracks: archive.tracks } }),
        }),
      },
    };
  }
  const make = (opts, extra = {}) => {
    const store = createAppStore({ persist: false });
    const { api, calls } = apiWith(opts);
    const resolver = createSourceResolver({ api, catalogue, getState: store.getState, dispatch: store.dispatch, ...extra });
    return { resolver, calls, store };
  };

  it('a free full-length source wins over YouTube, which is then not asked', async () => {
    const { resolver, calls } = make({ audius: [free], youtube: { ok: true, data: [video('Yt000000001', song.title, `${artist} - Topic`)] } });
    const r = await resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', tier: 'free', source: { provider: 'audius', playbackType: 'direct_audio' } });
    expect(calls.youtube).toBe(0);
  });

  it('YouTube comes next when no free source matches', async () => {
    const { resolver, calls } = make({ youtube: { ok: true, data: [video('Yt000000002', song.title, `${artist} - Topic`)] } });
    const r = await resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', tier: 'youtube', source: { providerTrackId: 'Yt000000002' } });
    expect(calls.audius).toBe(1);
    expect(calls.youtube).toBe(1);
  });

  it('uses SK’s cached YouTube lookup when available (protects the free quota)', async () => {
    const { resolver, calls } = make({ resolveYouTube: async () => ({ ok: true, data: { tracks: [video('Yt000000003', song.title, `${artist} - Topic`)] } }) });
    const r = await resolver.resolve(song.id);
    expect(r.source.providerTrackId).toBe('Yt000000003');
    expect(calls.resolve).toBe(1);
    expect(calls.youtube).toBe(0);
    // Remembered: a second tap spends nothing.
    await resolver.resolve(song.id);
    expect(calls.resolve).toBe(1);
  });

  it('the preview plays only as the last fallback, when the free YouTube quota is used up', async () => {
    for (const code of ['quota_low', 'quota_exceeded']) {
      const { resolver } = make({ resolveYouTube: async () => ({ ok: false, error: { code } }) });
      expect(await resolver.resolve(song.id)).toEqual(previewOf(song, code));
    }
  });

  it('a slow free provider never holds the song up: YouTube is asked after the time limit', async () => {
    const { resolver, calls } = make({ audius: [free], slowFree: true, youtube: { ok: true, data: [video('Yt000000004', song.title, `${artist} - Topic`)] } }, { freeTimeoutMs: 20 });
    const r = await resolver.resolve(song.id);
    expect(r.tier).toBe('youtube');
    expect(calls.youtube).toBe(1);
  });

  it('a free provider that is down is skipped for ten minutes, then tried again', async () => {
    let clock = 1_000_000;
    const yt = { ok: true, data: [video('Yt000000007', song.title, `${artist} - Topic`)] };
    const { resolver, calls } = make({ audiusDown: true, youtube: yt }, { now: () => clock });
    expect((await resolver.resolve(song.id)).tier).toBe('youtube');
    expect(calls.audius).toBe(1);
    const other = catalogue.getTrack('pal-pal-dil-ke-paas') ?? catalogue.allTracks().find((t) => t.id !== song.id);
    await resolver.resolve(other.id);
    expect(calls.audius).toBe(1); // skipped: no second wait on a dead service
    clock += 11 * 60_000;
    await resolver.resolve(song.id, { fresh: true });
    expect(calls.audius).toBe(2);
  });

  it('plays the artist’s own Internet Archive netlabel release (Creative Commons), ad-free', async () => {
    const tracks = [{ ...free, id: 'archive:rel1/01.mp3', provider: 'archive', providerTrackId: 'rel1/01.mp3', streamUrl: 'https://archive.org/download/rel1/01.mp3', rights: { ...free.rights, license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' }, sourceMeta: { channelTitle: artist, itemId: 'rel1' } }];
    const { resolver, calls } = make({ archive: { items: [{ id: 'rel1', artist }, { id: 'rel2', artist: 'Someone Else' }], tracks } });
    const r = await resolver.resolve(song.id);
    expect(r).toMatchObject({ status: 'resolved', tier: 'free', source: { provider: 'archive', playbackType: 'direct_audio' } });
    expect(calls.archive).toBe(1);
    expect(calls.youtube).toBe(0);
  });

  it('a source that failed to play is forgotten and skipped: "Try another version" finds the next', async () => {
    const results = { ok: true, data: [video('Yt000000005', song.title, `${artist} - Topic`), video('Yt000000006', `${song.title} (Official Video)`, `${artist}`)] };
    const { resolver, store } = make({ youtube: results });
    const first = await resolver.resolve(song.id);
    expect(first.source.providerTrackId).toBe('Yt000000005');
    expect(first.alternates.map((a) => a.providerTrackId)).toContain('Yt000000006');
    // YouTube refused both embeds (error 150): the controller reports them.
    resolver.markFailed(song.id, ['youtube:Yt000000005']);
    expect(store.getState().streams.resolutions[song.id]).toBeUndefined();
    const again = await resolver.resolve(song.id, { fresh: true });
    expect(again.source.providerTrackId).toBe('Yt000000006');
    resolver.markFailed(song.id, ['youtube:Yt000000006']);
    expect(await resolver.resolve(song.id, { fresh: true })).toEqual(previewOf(song, 'no_authorized_match'));
  });
});
