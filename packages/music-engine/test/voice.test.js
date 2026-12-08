import { describe, expect, it } from 'vitest';
import { validateCommand } from '@sk/api-contracts';
import { parseCommand } from '../src/assistant/intentParser.js';
import { createDialogue } from '../src/assistant/dialogue.js';
import { createFuzzyIndex, FUZZY, similarity } from '../src/assistant/fuzzy.js';
import { createMusicEngine } from '../src/index.js';

/**
 * The SK voice assistant's phrasebook: English, Hindi (Devanagari) and Hinglish. Every phrase
 * must parse to the expected intent AND pass the fixed command schema before anything runs.
 */
const PHRASES = [
  // Playback — English
  ['pause', 'pause', {}],
  ['resume', 'resume', {}],
  ['continue', 'resume', {}],
  ['stop the music', 'stop', {}],
  ['next song please', 'next', {}],
  ['skip', 'next', {}],
  ['previous song', 'previous', {}],
  ['shuffle on', 'shuffle', { enabled: true }],
  ['shuffle off', 'shuffle', { enabled: false }],
  ['repeat this song', 'repeat', { mode: 'one' }],
  ['repeat all', 'repeat', { mode: 'all' }],
  ['repeat off', 'repeat', { mode: 'off' }],
  ['fast forward 30 seconds', 'seek', { seconds: 30 }],
  ['rewind 10 seconds', 'seek', { seconds: -10 }],
  ['forward 2 minutes', 'seek', { seconds: 120 }],
  ['restart', 'restart', {}],
  ['play it again', 'restart', {}],
  // Playback — Hinglish
  ['pause kar do', 'pause', {}],
  ['gaana roko', 'pause', {}],
  ['band karo', 'stop', {}],
  ['agla gaana', 'next', {}],
  ['pichla', 'previous', {}],
  ['10 second peeche karo', 'seek', { seconds: -10 }],
  ['thoda aage', 'seek', { seconds: 10 }],
  ['shuru se bajao', 'restart', {}],
  ['dobara bajao', 'restart', {}],
  // Playback — Hindi
  ['अगला गाना', 'next', {}],
  ['पिछला गाना', 'previous', {}],
  ['रोको', 'pause', {}],
  ['गाना बंद करो', 'stop', {}],
  ['फिर से बजाओ', 'restart', {}],
  // Volume
  ['volume up', 'volume', { direction: 'up' }],
  ['volume down', 'volume', { direction: 'down' }],
  ['louder', 'volume', { direction: 'up' }],
  ['quieter', 'volume', { direction: 'down' }],
  ['set volume to 30 percent', 'volume', { direction: 'set', level: 0.3 }],
  ['awaaz kam karo', 'volume', { direction: 'down' }],
  ['dheere karo', 'volume', { direction: 'down' }],
  ['awaaz badhao', 'volume', { direction: 'up' }],
  ['awaaz zyada karo', 'volume', { direction: 'up' }],
  ['आवाज़ कम करो', 'volume', { direction: 'down' }],
  ['आवाज़ बढ़ाओ', 'volume', { direction: 'up' }],
  ['mute', 'mute', { enabled: true }],
  ['mute karo', 'mute', { enabled: true }],
  ['unmute', 'mute', { enabled: false }],
  // Search and play
  ['play Kesariya', 'play', { query: 'kesariya' }],
  ['Kesariya chalao', 'play', { query: 'kesariya' }],
  ['Tum Hi Ho laga do', 'play', { query: 'tum hi ho' }],
  ['Channa Mereya baja do', 'play', { query: 'channa mereya' }],
  ['Kesariya play kar do', 'play', { query: 'kesariya' }],
  ['kesariya gaana bajao', 'play', { query: 'kesariya' }],
  ['केसरिया बजाओ', 'play', { query: 'केसरिया' }],
  ['OK SK play Kesariya', 'play', { query: 'kesariya' }],
  ['Hey SK play Tum Hi Ho', 'play', { query: 'tum hi ho' }],
  ['songs by Shreya Ghoshal', 'play', { query: 'songs by shreya ghoshal' }],
  ['Rockstar songs', 'play', { query: 'rockstar songs' }],
  ['2010 hits bajao', 'play', { query: '2010 hits' }],
  ['Punjabi hits', 'play', { query: 'punjabi hits' }],
  ['Pakistani songs chalao', 'play', { query: 'pakistani songs' }],
  ['ghazals sunao', 'play', { query: 'ghazals' }],
  ['old classics', 'play', { query: 'old classics' }],
  // Mood
  ['play romantic songs', 'play', { query: 'romantic songs' }],
  ['party songs bajao', 'play', { query: 'party songs' }],
  ['workout music', 'play', { query: 'workout music' }],
  ['road trip songs', 'play', { query: 'road trip songs' }],
  ['sleep songs', 'play', { query: 'sleep songs' }],
  ['kuch sad sa lagao', 'play', { query: 'sad' }],
  ['kuch romantic sunao', 'play', { query: 'romantic' }],
  ['mood thoda sad hai', 'mood', { mood: 'sad' }],
  // Queue and library
  ['add Kesariya to the queue', 'queue', { query: 'kesariya' }],
  ['play Kesariya next', 'playNext', { query: 'kesariya' }],
  ['kesariya iske baad bajao', 'playNext', { query: 'kesariya' }],
  ['clear queue', 'clearQueue', {}],
  ['queue khali karo', 'clearQueue', {}],
  ['like this song', 'like', {}],
  ['add this to my Road Trip playlist', 'addToPlaylist', { name: 'road trip' }],
  ['show my playlists', 'navigate', { page: 'playlists' }],
  ['meri playlists dikhao', 'navigate', { page: 'playlists' }],
  ['play my liked songs', 'play', { query: 'favourites' }],
  // Questions
  ['what is this song', 'nowPlaying', { aspect: 'song' }],
  ['who sings this', 'nowPlaying', { aspect: 'singer' }],
  ['which movie is this from', 'nowPlaying', { aspect: 'movie' }],
  ['ye gaana kis film ka hai', 'nowPlaying', { aspect: 'movie' }],
  ['कौन सा गाना है', 'nowPlaying', { aspect: 'song' }],
  ['किसने गाया', 'nowPlaying', { aspect: 'singer' }],
  // Navigation
  ['open home', 'navigate', { page: 'home' }],
  ['go to search', 'navigate', { page: 'search' }],
  ['open explore', 'navigate', { page: 'explore' }],
  ['open settings', 'navigate', { page: 'settings' }],
  ['settings kholo', 'navigate', { page: 'settings' }],
  ['सेटिंग्स खोलो', 'navigate', { page: 'settings' }],
  ['Arijit Singh ka page kholo', 'navigate', { page: 'artist', query: 'arijit singh' }],
  ['go to singer Shreya Ghoshal', 'navigate', { page: 'artist', query: 'shreya ghoshal' }],
  // Context
  ['next song by the same singer', 'sameArtist', {}],
  ['isi singer ka aur gaana', 'sameArtist', {}],
  ['more like this', 'similar', {}],
  // Wake word and answers
  ['SK suno', 'wake', {}],
  ['हे एसके सुनो', 'wake', {}],
  ['Hey SK', 'wake', {}],
  ['yes', 'confirm', { answer: 'yes' }],
  ['haan', 'confirm', { answer: 'yes' }],
  ['हाँ', 'confirm', { answer: 'yes' }],
  ['no', 'confirm', { answer: 'no' }],
  ['nahi', 'confirm', { answer: 'no' }],
  ['नहीं', 'confirm', { answer: 'no' }],
];

describe('SK voice phrasebook (English, Hindi, Hinglish)', () => {
  it('has well over 60 phrases', () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(60);
  });

  it.each(PHRASES)('“%s” → %s', (phrase, intent, params) => {
    const command = parseCommand(phrase);
    expect(command.intent).toBe(intent);
    expect(command.params).toEqual(params);
    expect(validateCommand(command)).toEqual({ valid: true, errors: [] });
  });

  it('marks the language it heard', () => {
    expect(parseCommand('अगला गाना').language).toBe('hi');
    expect(parseCommand('Kesariya chalao').language).toBe('hinglish');
    expect(parseCommand('play Kesariya').language).toBe('en');
  });
});

describe('command schema for voice controls', () => {
  it.each([
    [{ intent: 'seek', params: { seconds: 0 } }, 'seconds'],
    [{ intent: 'seek', params: { seconds: 9999 } }, 'seconds'],
    [{ intent: 'seek', params: { seconds: 1.5 } }, 'seconds'],
    [{ intent: 'navigate', params: { page: 'https://evil.example' } }, 'page'],
    [{ intent: 'navigate', params: { page: 'admin' } }, 'page'],
    [{ intent: 'confirm', params: { answer: 'maybe' } }, 'answer'],
    [{ intent: 'nowPlaying', params: { aspect: 'lyrics' } }, 'aspect'],
    [{ intent: 'playNext', params: { query: 'x'.repeat(201) } }, 'query'],
    [{ intent: 'restart', params: { seconds: 5 } }, 'not allowed'],
    [{ intent: 'runScript', params: {} }, 'unknown intent'],
  ])('rejects %j', (command, problem) => {
    const { valid, errors } = validateCommand(command);
    expect(valid).toBe(false);
    expect(errors.join(' ')).toContain(problem);
  });

  it('accepts the new controls with valid values', () => {
    for (const c of [
      { intent: 'seek', params: { seconds: -30 } },
      { intent: 'restart', params: {} },
      { intent: 'clearQueue', params: {} },
      { intent: 'playNext', params: { query: 'kesariya' } },
      { intent: 'navigate', params: { page: 'artist', query: 'arijit singh' } },
      { intent: 'sameArtist', params: {} },
      { intent: 'confirm', params: { answer: 'yes' } },
      { intent: 'nowPlaying', params: { aspect: 'movie' } },
    ]) expect(validateCommand(c).valid, c.intent).toBe(true);
  });

  it('turns anything the schema refuses into "unknown", never a half-valid command', () => {
    const c = parseCommand('volume 400 percent');
    expect(validateCommand(c).valid).toBe(true);
    expect(c.params.level).toBeLessThanOrEqual(1);
  });
});

describe('misheard names (fuzzy matching)', () => {
  const engine = createMusicEngine();

  it.each([
    ['kesaria', 'track', 'kesariya'],
    ['arjit singh', 'artist', 'arijit-singh'],
    ['shahrukh khan', 'actor', 'shah-rukh-khan'],
    ['channa mereya', 'track', 'channa-mereya'],
    ['rockstar', 'movie', 'rockstar'],
  ])('“%s” → %s %s', (heard, kind, id) => {
    const [best] = engine.fuzzyFind(heard, { min: FUZZY.ask });
    expect(best).toMatchObject({ kind, id });
  });

  it('finds nothing for words that name nothing', () => {
    expect(engine.fuzzyFind('xyz qwerty', { min: FUZZY.ask })).toEqual([]);
  });

  it('scores spelling slips high and different names low', () => {
    expect(similarity('kesaria', 'Kesariya')).toBeGreaterThanOrEqual(FUZZY.ask);
    expect(similarity('a completely different long title', 'Tum Hi Ho')).toBeLessThan(FUZZY.ask);
    const find = createFuzzyIndex([{ kind: 'track', id: 'a', name: 'Lag Ja Gale' }]);
    expect(find('lag ja galey')[0]).toMatchObject({ id: 'a' });
  });

  it('lists heroes and heroines with the songs from their films', () => {
    const actor = engine.catalogue.getActor('shah-rukh-khan');
    expect(actor.trackIds.length).toBeGreaterThan(0);
    expect(engine.catalogue.allActors()[0].trackIds.length).toBeGreaterThanOrEqual(actor.trackIds.length);
  });
});

describe('“Did you say …?” confirmation', () => {
  it('a yes plays the guess, a no drops it, and another request replaces it', () => {
    const d = createDialogue();
    const target = { kind: 'track', id: 'kesariya', name: 'Kesariya' };
    d.setPending({ kind: 'confirm', target });
    expect(d.answer('haan', parseCommand('haan'))).toEqual({ kind: 'confirm', yes: true, target });
    d.setPending({ kind: 'confirm', target });
    expect(d.answer('no', parseCommand('no'))).toEqual({ kind: 'confirm', yes: false, target });
    d.setPending({ kind: 'confirm', target });
    expect(d.answer('play tum hi ho', parseCommand('play tum hi ho'))).toBeNull();
    expect(d.getPending()).toBeNull();
  });
});
