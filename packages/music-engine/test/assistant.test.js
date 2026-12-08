import { describe, expect, it } from 'vitest';
import { validateCommand } from '@sk/api-contracts';
import { parseCommand } from '../src/assistant/intentParser.js';
import { detectWakePhrase } from '../src/assistant/wakeWord.js';
import { createDialogue, parseRefinement, pickOption } from '../src/assistant/dialogue.js';

const intentOf = (text) => parseCommand(text);

describe('wake phrase', () => {
  it('hears "Hey SK" the ways speech recognition writes it', () => {
    for (const heard of ['Hey SK', 'hey s k', 'Hi SK play music', 'ok eskay', 'hey esk', 'हे एसके', 'SK']) {
      expect(detectWakePhrase(heard).matched, heard).toBe(true);
    }
    expect(detectWakePhrase('Hey SK play Tum Hi Ho').remainder).toBe('play tum hi ho');
  });

  it('ignores ordinary speech and the name in the middle of a sentence', () => {
    for (const heard of ['play some music', 'the task is done', 'ask him', 'skip this one', 'i like sk music']) {
      expect(detectWakePhrase(heard).matched, heard).toBe(false);
    }
  });
});

describe('new intents', () => {
  it('answers to its name alone', () => {
    expect(intentOf('Hey SK')).toMatchObject({ intent: 'wake' });
  });

  it('tells stop from pause', () => {
    expect(intentOf('stop')).toMatchObject({ intent: 'stop' });
    expect(intentOf('band karo')).toMatchObject({ intent: 'stop' });
    expect(intentOf('gaana band karo')).toMatchObject({ intent: 'stop' });
    expect(intentOf('गाना बंद करो')).toMatchObject({ intent: 'stop' });
    expect(intentOf('pause')).toMatchObject({ intent: 'pause' });
  });

  it('knows "what is playing"', () => {
    for (const t of ['what is playing', 'which song is this', 'kaun sa gaana hai']) expect(intentOf(t).intent, t).toBe('nowPlaying');
  });

  it('plays a numbered result', () => {
    expect(intentOf('play the second one')).toMatchObject({ intent: 'playIndex', params: { index: 1 } });
    expect(intentOf('doosra wala bajao')).toMatchObject({ intent: 'playIndex', params: { index: 1 } });
    expect(intentOf('play number 3')).toMatchObject({ intent: 'playIndex', params: { index: 2 } });
    expect(intentOf('play the last one')).toMatchObject({ intent: 'playIndex', params: { index: 49 } });
  });

  it('finds new music by region', () => {
    expect(intentOf('find new Pakistani romantic songs')).toMatchObject({ intent: 'discover', params: { region: 'pakistani', sort: 'recent' } });
  });

  it('plays more like the current song', () => {
    expect(intentOf('play something similar')).toMatchObject({ intent: 'similar' });
  });

  it('opens one of the listener’s playlists', () => {
    expect(intentOf('play my workout playlist')).toMatchObject({ intent: 'playPlaylist', params: { name: 'workout' } });
  });

  it('drops filler words from a request', () => {
    expect(intentOf('mujhe aaj kuch peaceful sunna hai')).toMatchObject({ intent: 'play', params: { query: 'peaceful' } });
  });

  it('only produces commands the shared contract accepts', () => {
    const samples = ['Hey SK', 'stop', 'what is playing', 'play the second one', 'find new Pakistani romantic songs', 'play something similar', 'play my workout playlist', 'add it to favourites', 'next song'];
    for (const s of samples) expect(validateCommand(intentOf(s)), s).toEqual({ valid: true, errors: [] });
  });
});

describe('conversation', () => {
  it('reads a short answer to "which songs?"', () => {
    expect(parseRefinement('romantic')).toEqual({ sort: 'popular', mood: 'romantic' });
    expect(parseRefinement('latest releases')).toMatchObject({ sort: 'recent' });
    expect(parseRefinement('naye wale')).toMatchObject({ sort: 'recent' });
    expect(parseRefinement('play the weather')).toBeNull();
  });

  it('picks an option by number or by name', () => {
    const options = [{ name: 'Road Trip' }, { name: 'Workout' }];
    expect(pickOption('the second one', options, (o) => o.name)).toBe(options[1]);
    expect(pickOption('road trip', options, (o) => o.name)).toBe(options[0]);
    expect(pickOption('something else', options, (o) => o.name)).toBeNull();
    // A number that is part of a name is the name, not a position.
    const trips = [{ name: 'Road Trip 2' }, { name: 'Road Trip' }];
    expect(pickOption('road trip 2', trips, (o) => o.name)).toBe(trips[0]);
    expect(pickOption('road trip', trips, (o) => o.name)).toBe(trips[1]);
    expect(pickOption('the second one', trips, (o) => o.name)).toBe(trips[1]);
  });

  it('continues the last question, then forgets it', () => {
    const d = createDialogue();
    d.setPending({ kind: 'artist-refine', artist: { id: 'arijit-singh', name: 'Arijit Singh' } });
    expect(d.answer('romantic', parseCommand('romantic'))).toEqual({ kind: 'artist-refine', artist: { id: 'arijit-singh', name: 'Arijit Singh' }, sort: 'popular', mood: 'romantic' });
    expect(d.getPending()).toBeNull();
    expect(d.answer('romantic', parseCommand('romantic'))).toBeNull();
  });

  it('drops the question when the listener moves on or waits too long', () => {
    let t = 0;
    const d = createDialogue({ ttlMs: 1000, now: () => t });
    d.setPending({ kind: 'playlist-theme' });
    expect(d.answer('next', parseCommand('next'))).toBeNull(); // a transport command cancels it
    d.setPending({ kind: 'playlist-theme' });
    t = 2000;
    expect(d.answer('long drive', parseCommand('long drive'))).toBeNull();
  });

  it('remembers the last numbered list', () => {
    const d = createDialogue();
    d.setResults(['a', 'b', 'c']);
    expect(d.resultAt(1)).toBe('b');
    expect(d.resultAt(49)).toBe('c');
    expect(d.resultAt(7)).toBeNull();
  });
});

describe('the brief’s conversation (rules only, no AI service)', () => {
  it('hears a mood and asks what kind of music', () => {
    expect(intentOf('Mood thoda sad hai')).toMatchObject({ intent: 'mood', params: { mood: 'sad' } });
    expect(intentOf('I am feeling low')).toMatchObject({ intent: 'mood', params: { mood: 'sad' } });
    expect(intentOf('aaj mood accha hai')).toMatchObject({ intent: 'mood', params: { mood: 'happy' } });
    // A request to play is a request, not a mood statement.
    expect(intentOf('I’m in the mood for romantic songs')).toMatchObject({ intent: 'play', params: { query: 'romantic songs' } });
  });

  it('plays a singer, the favourites, and changes the volume in Hinglish', () => {
    expect(intentOf('Atif Aslam ke songs play karo')).toMatchObject({ intent: 'play', params: { query: 'atif aslam songs' } });
    for (const t of ['Mere favourite songs play karo', 'play my favourites', 'favourite gaane bajao']) expect(intentOf(t), t).toMatchObject({ intent: 'play', params: { query: 'favourites' } });
    expect(intentOf('Volume kam karo')).toMatchObject({ intent: 'volume', params: { direction: 'down' } });
    expect(intentOf('thoda dheere')).toMatchObject({ intent: 'volume', params: { direction: 'down' } });
    expect(intentOf('zara tez karo')).toMatchObject({ intent: 'volume', params: { direction: 'up' } });
    expect(intentOf('Next song')).toMatchObject({ intent: 'next' });
  });

  it('adds to and removes from a named playlist', () => {
    expect(intentOf('add this song to road trip')).toMatchObject({ intent: 'addToPlaylist', params: { name: 'road trip' } });
    expect(intentOf('add this to my road trip playlist')).toMatchObject({ intent: 'addToPlaylist', params: { name: 'road trip' } });
    expect(intentOf('yeh gaana road trip mein daalo')).toMatchObject({ intent: 'addToPlaylist', params: { name: 'road trip' } });
    expect(intentOf('add to playlist')).toMatchObject({ intent: 'addToPlaylist', params: {} });
    expect(intentOf('add this to favourites')).toMatchObject({ intent: 'like' });
    expect(intentOf('remove this song from road trip')).toMatchObject({ intent: 'removeFromPlaylist', params: { name: 'road trip' } });
    expect(intentOf('is gaane ko road trip se hatao')).toMatchObject({ intent: 'removeFromPlaylist', params: { name: 'road trip' } });
  });

  it('queues, recommends, searches and explains the current song', () => {
    expect(intentOf('add kesariya to the queue')).toMatchObject({ intent: 'queue', params: { query: 'kesariya' } });
    for (const t of ['recommend songs', 'kuch accha sunao', 'surprise me']) expect(intentOf(t).intent, t).toBe('recommend');
    expect(intentOf('recommend some sad songs')).toMatchObject({ intent: 'play', params: { query: 'sad' } });
    expect(intentOf('search singer Shreya Ghoshal')).toMatchObject({ intent: 'search', params: { query: 'shreya ghoshal' } });
    expect(intentOf('search movie Rockstar')).toMatchObject({ intent: 'search', params: { query: 'rockstar' } });
    for (const t of ['what song is this', 'tell me about this song', 'who sings this', 'kisne gaaya', 'which movie is this from']) expect(intentOf(t).intent, t).toBe('nowPlaying');
  });

  it('only produces commands the shared contract accepts', () => {
    const samples = ['Mood thoda sad hai', 'add this song to road trip', 'add to playlist', 'is gaane ko road trip se hatao', 'add kesariya to the queue', 'kuch accha sunao', 'search singer Shreya Ghoshal', 'Mere favourite songs play karo'];
    for (const s of samples) expect(validateCommand(intentOf(s)), s).toEqual({ valid: true, errors: [] });
    expect(validateCommand({ intent: 'mood', params: { mood: '<script>' } }).valid).toBe(false);
  });

  it('follows up a mood with the listener’s choice', () => {
    const d = createDialogue();
    const options = [{ label: 'Emotional Bollywood', query: 'sad bollywood' }, { label: 'Peaceful music', free: 'free-piano' }];
    d.setPending({ kind: 'mood-refine', options });
    expect(d.answer('peaceful', parseCommand('peaceful'))).toEqual({ kind: 'mood-refine', option: options[1] });
    d.setPending({ kind: 'mood-refine', options });
    expect(d.answer('haan', parseCommand('haan'))).toEqual({ kind: 'mood-refine', option: options[0] });
    d.setPending({ kind: 'mood-refine', options });
    expect(d.answer('the second one', parseCommand('the second one'))).toEqual({ kind: 'mood-refine', option: options[1] });
  });

  it('asks which playlist when several could hold the song', () => {
    const d = createDialogue();
    const options = [{ id: 'p1', name: 'Road Trip' }, { id: 'p2', name: 'Road Trip 2' }];
    d.setPending({ kind: 'pick-playlist-add', options, trackId: 't1' });
    expect(d.answer('road trip 2', parseCommand('road trip 2'))).toEqual({ kind: 'pick-playlist-add', playlist: options[1], trackId: 't1' });
  });
});
