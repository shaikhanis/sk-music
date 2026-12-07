import { describe, expect, it } from 'vitest';
import { isPlayable, validateCommand, validateProvider, validateTrack } from '../src/index.js';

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
  const base = {
    id: 'youtube:abcdefghijk', provider: 'youtube', providerTrackId: 'abcdefghijk', title: 'T', artist: 'A',
    artistIds: [], genres: [], moods: [], album: null, artwork: null, duration: 10, durationSec: 10, year: null,
    playbackType: 'youtube_embed', playbackAvailability: 'available', streamUrl: null,
    rights: { streaming: true, download: false, commercialUse: false, license: 'YouTube Terms of Service (embedded player)', licenseUrl: null, attribution: 'A on YouTube', sourceUrl: null },
  };

  it('accepts a well-formed official-embed track', () => {
    expect(validateTrack(base)).toEqual([]);
    expect(isPlayable(base)).toBe(true);
  });

  it('rejects playable tracks without streaming rights', () => {
    expect(validateTrack({ ...base, rights: { ...base.rights, streaming: false } })).toContain('a playable track needs streaming permission');
  });

  it('never lets a YouTube track carry a stream URL or a bad id', () => {
    const problems = validateTrack({ ...base, providerTrackId: 'x', streamUrl: 'https://example.com/a.mp3' });
    expect(problems).toContain('youtube_embed needs a valid video id');
    expect(problems).toContain('youtube_embed tracks must never carry a stream URL');
  });

  it('requires https audio and a licence URL for direct audio', () => {
    const problems = validateTrack({ ...base, provider: 'jamendo', playbackType: 'direct_audio', streamUrl: 'http://insecure' });
    expect(problems).toContain('direct_audio needs an https streamUrl');
    expect(problems).toContain('direct_audio needs a licence URL');
  });

  it('keeps metadata-only tracks unplayable and forbids downloads', () => {
    const meta = { ...base, provider: 'sk-demo', playbackType: 'none', playbackAvailability: 'requires_resolution', rights: { ...base.rights, streaming: false, license: 'Metadata only' } };
    expect(validateTrack(meta)).toEqual([]);
    expect(isPlayable(meta)).toBe(false);
    expect(validateTrack({ ...meta, rights: { ...meta.rights, streaming: true } })).toContain('a metadata-only track cannot claim streaming rights');
    expect(validateTrack({ ...base, rights: { ...base.rights, download: true } })).toContain('SK does not offer downloads');
  });
});

describe('provider contract', () => {
  it('requires declared capabilities', () => {
    expect(validateProvider({ id: 'x', name: 'X', status: 'active', requirements: [] })).not.toEqual([]);
  });
});
