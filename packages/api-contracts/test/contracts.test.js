import { describe, expect, it } from 'vitest';
import { validateCommand, validateProvider, validateTrack } from '../src/index.js';

describe('command schema', () => {
  it('accepts whitelisted commands', () => {
    expect(validateCommand({ intent: 'repeat', params: { mode: 'one' } }).valid).toBe(true);
    expect(validateCommand({ intent: 'volume', params: { direction: 'set', level: 0.4 } }).valid).toBe(true);
  });

  it('rejects unknown intents and parameters', () => {
    expect(validateCommand({ intent: 'eval', params: {} }).valid).toBe(false);
    expect(validateCommand({ intent: 'pause', params: { code: 'x' } }).valid).toBe(false);
    expect(validateCommand({ intent: 'volume', params: { level: 7 } }).valid).toBe(false);
    expect(validateCommand({ intent: 'play', params: { query: 'x'.repeat(201) } }).valid).toBe(false);
  });
});

describe('track contract', () => {
  it('rejects streamable tracks without streaming rights', () => {
    const problems = validateTrack({
      id: 't', provider: 'p', providerTrackId: 't', title: 'T', attribution: 'a',
      artistIds: ['a'], composerIds: [], lyricistIds: [], genres: [], moods: [],
      durationSec: 10, year: 2000, availability: 'available',
      playback: { type: 'direct-stream', streamable: true },
      license: { streaming: false, download: false },
    });
    expect(problems).toContain('a track cannot be streamable without streaming permission');
  });
});

describe('provider contract', () => {
  it('requires declared capabilities', () => {
    expect(validateProvider({ id: 'x', name: 'X', status: 'active', requirements: [] })).not.toEqual([]);
  });
});
