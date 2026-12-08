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
