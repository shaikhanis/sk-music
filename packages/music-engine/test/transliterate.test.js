import { describe, expect, it } from 'vitest';
import { createMusicEngine, hasDevanagari, transliterate } from '../src/index.js';

describe('Devanagari transliteration', () => {
  it('turns Hindi speech into Hinglish that search understands', () => {
    expect(transliterate('अरिजीत सिंह')).toBe('arijit singh');
    expect(transliterate('किशोर कुमार')).toBe('kishor kumar');
    expect(transliterate('तुम ही हो')).toBe('tum hi ho');
    expect(transliterate('लग जा गले')).toBe('lag ja gale');
    expect(transliterate('ज़िंदगी')).toBe('zindagi');
  });

  it('leaves Latin text alone', () => {
    expect(transliterate('Play Tum Hi Ho')).toBe('Play Tum Hi Ho');
    expect(hasDevanagari('play')).toBe(false);
    expect(hasDevanagari('बजाओ')).toBe(true);
  });

  it('finds catalogue artists from transliterated names', () => {
    const engine = createMusicEngine();
    const r = engine.resolvePlay(transliterate('अरिजीत सिंह'));
    expect(r.kind).toBe('play');
    expect(r.label.toLowerCase()).toContain('arijit');
  });
});
