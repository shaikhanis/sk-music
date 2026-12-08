import { describe, expect, it } from 'vitest';
import { validateTrack } from '@sk/api-contracts';
import { createMusicEngine } from '../src/index.js';

const engine = createMusicEngine();
const { catalogue } = engine;

describe('demo catalogue', () => {
  it('every track satisfies the track contract', () => {
    for (const track of catalogue.allTracks()) {
      expect(validateTrack(track), track.id).toEqual([]);
    }
  });

  it('is metadata only: never claims streaming or download rights and never plays by itself', () => {
    for (const track of catalogue.allTracks()) {
      expect(track.rights.streaming).toBe(false);
      expect(track.rights.download).toBe(false);
      expect(track.playbackType).toBe('none');
      expect(track.playbackAvailability).toBe('requires_resolution');
      expect(track.streamUrl).toBeNull();
    }
  });

  it('has unique track ids and resolvable editorial playlists', () => {
    const ids = catalogue.allTracks().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const playlist of catalogue.allPlaylists()) expect(playlist.trackIds.length).toBeGreaterThan(5);
  });

  it('derives movie relationships from track credits', () => {
    const movie = catalogue.getMovie('aashiqui-2');
    expect(movie.trackIds).toContain('tum-hi-ho');
    expect(movie.composerIds).toEqual(expect.arrayContaining(['mithoon', 'jeet-gannguli', 'ankit-tiwari']));
    expect(movie.singerIds).toContain('arijit-singh');
  });

  it('covers every taxonomy language and decade', () => {
    for (const lang of ['hindi', 'english', 'punjabi', 'marathi', 'tamil', 'telugu', 'malayalam', 'bengali', 'kannada', 'gujarati', 'international']) {
      expect(catalogue.collectionTracks('language', lang).length, lang).toBeGreaterThan(0);
    }
    for (const decade of ['1950s', '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s']) {
      expect(catalogue.collectionTracks('decade', decade).length, decade).toBeGreaterThan(0);
    }
  });
});

describe('unified search', () => {
  it('finds a song by title', () => {
    expect(engine.search('Play Tum Hi Ho').trackIds[0]).toBe('tum-hi-ho');
  });

  it('understands artist queries', () => {
    const r = engine.search('Arijit Singh songs');
    expect(r.top).toEqual({ type: 'artist', id: 'arijit-singh' });
    expect(r.trackIds.every((id) => catalogue.getTrack(id).artistIds.includes('arijit-singh'))).toBe(true);
  });

  it('understands movie queries', () => {
    const r = engine.search('Songs from Aashiqui 2');
    expect(r.parsed.movieId).toBe('aashiqui-2');
    expect(r.trackIds.every((id) => catalogue.getTrack(id).movieId === 'aashiqui-2')).toBe(true);
  });

  it('combines artist and movie', () => {
    const r = engine.search('Find Arijit Singh songs in Aashiqui 2');
    expect(r.trackIds.length).toBeGreaterThan(0);
    for (const id of r.trackIds) {
      const t = catalogue.getTrack(id);
      expect(t.movieId).toBe('aashiqui-2');
      expect(t.artistIds).toContain('arijit-singh');
    }
  });

  it('combines mood, language, decade and era filters', () => {
    expect(engine.search('Romantic songs from the 2000s').parsed.filters).toMatchObject({ mood: 'romantic', decade: '2000s' });
    expect(engine.search('KK sad songs').parsed).toMatchObject({ artistIds: ['kk'], filters: { mood: 'sad' } });
    expect(engine.search('English workout music').parsed.filters).toMatchObject({ language: 'english', mood: 'workout' });
    const old = engine.search('Old Kishore Kumar hits');
    expect(old.trackIds.every((id) => catalogue.getTrack(id).year <= 1989)).toBe(true);
  });

  it('widens a sparse single year to its decade', () => {
    const r = engine.search('Best Hindi songs from 1990');
    expect(r.trackIds.length).toBeGreaterThan(3);
    expect(r.trackIds.every((id) => catalogue.getTrack(id).language === 'hindi')).toBe(true);
  });

  it('offers did-you-mean suggestions for typos', () => {
    const r = engine.search('zzqx kishor kumarr');
    expect(r.total === 0 ? r.didYouMean.length : r.total).toBeGreaterThan(0);
  });

  it('suggests across categories while typing', () => {
    const types = engine.suggest('ari').map((s) => s.type);
    expect(types).toContain('artist');
  });
});

describe('SK AI intent parsing', () => {
  const cases = [
    ['SK, play Arijit Singh.', 'play'],
    ['SK, next song.', 'next'],
    ['SK, previous song.', 'previous'],
    ['SK, pause.', 'pause'],
    ['SK, resume.', 'resume'],
    ['SK, shuffle.', 'shuffle'],
    ['SK, add this song to my favourites.', 'like'],
    ['SK, create a romantic playlist.', 'createPlaylist'],
    ['SK, play my recently played songs.', 'playRecent'],
    ['SK, lower the volume.', 'volume'],
    ['agla gaana', 'next'],
    ['awaaz kam karo', 'volume'],
    ['arijit singh ke gaane bajao', 'play'],
    ['गाना रोको', 'pause'],
  ];
  it.each(cases)('%s → %s', (utterance, intent) => {
    expect(engine.parseCommand(utterance).intent).toBe(intent);
  });

  it('extracts the repeat mode', () => {
    expect(engine.parseCommand('SK, repeat this song.').params).toEqual({ mode: 'one' });
  });

  it('asks for clarification when several versions match', () => {
    const r = engine.resolvePlay('Sunn Raha Hai');
    expect(r.kind).toBe('clarify');
    expect(r.options).toEqual(expect.arrayContaining(['sunn-raha-hai', 'sunn-raha-hai-female']));
  });

  it('resolves vibe requests to a mood mix', () => {
    const r = engine.resolvePlay('something sad');
    expect(r.kind).toBe('play');
    // "sad" deliberately includes heartbreak songs.
    expect(r.trackIds.every((id) => catalogue.getTrack(id).moods.some((m) => m === 'sad' || m === 'heartbreak'))).toBe(true);
  });

  it('asks which song when a short query matches several titles', () => {
    expect(engine.resolvePlay('tum').kind).toBe('clarify');
  });

  it('ranks an exactly named playlist first', () => {
    expect(engine.search('midnight drive').top).toEqual({ type: 'playlist', id: 'sk-midnight-drive' });
  });

  it('plays a movie soundtrack', () => {
    const r = engine.resolvePlay('music from Rockstar');
    expect(r.kind).toBe('play');
    expect(r.trackIds.every((id) => catalogue.getTrack(id).movieId === 'rockstar')).toBe(true);
  });
});

describe('recommendations', () => {
  it('builds a mood mix close to the requested length', () => {
    const mix = engine.recommend.moodMix({ mood: 'romantic', minutes: 30 });
    expect(mix.durationSec).toBeGreaterThanOrEqual(30 * 60);
    expect(mix.durationSec).toBeLessThan(30 * 60 + 700);
  });

  it('artist radio starts with the artist', () => {
    const radio = engine.recommend.artistRadio('kishore-kumar');
    expect(catalogue.getTrack(radio[0]).artistIds).toContain('kishore-kumar');
  });

  describe('keep playing when the queue ends', () => {
    const lead = (id) => catalogue.getTrack(id).artistIds[0];

    it('continues with songs like the last one, new to this session, no artist twice in a row', () => {
      const next = engine.recommend.continueListening({ recentIds: ['tum-hi-ho'], limit: 8 });
      expect(next).toHaveLength(8);
      expect(next).not.toContain('tum-hi-ho');
      expect(new Set(next).size).toBe(8);
      expect(lead(next[0])).not.toBe('arijit-singh');
      for (let i = 1; i < next.length; i += 1) expect(lead(next[i])).not.toBe(lead(next[i - 1]));
      const seed = catalogue.getTrack('tum-hi-ho');
      expect(next.filter((id) => catalogue.getTrack(id).language === seed.language).length).toBeGreaterThanOrEqual(6);
    });

    it('steers away from skipped songs and artists, towards liked artists', () => {
      const base = engine.recommend.continueListening({ recentIds: ['tum-hi-ho'], limit: 10 });
      const skippedArtist = lead(base[0]);
      const after = engine.recommend.continueListening({ recentIds: ['tum-hi-ho'], skippedIds: [base[0]], limit: 10 });
      expect(after).not.toContain(base[0]);
      expect(after.filter((id) => lead(id) === skippedArtist).length).toBeLessThan(base.filter((id) => lead(id) === skippedArtist).length + 1);
      const liked = catalogue.allTracks().filter((t) => t.artistIds[0] === 'kishore-kumar').map((t) => t.id);
      const withLikes = engine.recommend.continueListening({ recentIds: ['tum-hi-ho'], likedIds: liked, limit: 10 });
      expect(withLikes.filter((id) => lead(id) === 'kishore-kumar').length).toBeGreaterThan(base.filter((id) => lead(id) === 'kishore-kumar').length);
    });

    it('only offers songs that can play, and leans on likes when the last song is not in the catalogue', () => {
      const playable = new Set(catalogue.allTracks().slice(0, 40).map((t) => t.id));
      const next = engine.recommend.continueListening({ recentIds: ['youtube:abcdefghijk'], likedIds: ['lag-ja-gale'], canPlay: (t) => playable.has(t.id), limit: 6 });
      expect(next.length).toBeGreaterThan(0);
      expect(next.every((id) => playable.has(id))).toBe(true);
    });
  });
});

describe('play requests for one artist', () => {
  it('plays the artist’s earliest songs, and says so, when nothing matches exactly', async () => {
    const { resolvePlayRequest, createSearchEngine, createRecommender } = await import('../src/index.js');
    const r = resolvePlayRequest('Arijit Singh old songs', { catalogue, searchEngine: createSearchEngine(catalogue), recommender: createRecommender(catalogue) });
    expect(r).toMatchObject({ kind: 'play', label: 'Arijit Singh’s earliest songs' });
    expect(r.note).toMatch(/none of arijit singh’s songs .* match exactly/i);
    expect(r.trackIds.length).toBeGreaterThan(0);
    const years = catalogue.getTracks(r.trackIds).map((t) => t.year ?? 9999);
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });
});
