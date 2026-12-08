import { afterEach, describe, expect, it, vi } from 'vitest';
import { setMediaPosition } from './mediaSession.js';

// jsdom has no Media Session API: a stand-in records what the lock screen would be told.
function stubMediaSession() {
  const setPositionState = vi.fn();
  Object.defineProperty(navigator, 'mediaSession', { value: { setPositionState, setActionHandler: vi.fn(), metadata: null, playbackState: 'none' }, configurable: true });
  return setPositionState;
}

afterEach(() => {
  delete navigator.mediaSession;
});

describe('lock-screen progress (Media Session position state)', () => {
  it('reports position and duration for direct audio', () => {
    const setPositionState = stubMediaSession();
    setMediaPosition(12.5, 30);
    expect(setPositionState).toHaveBeenCalledWith({ duration: 30, playbackRate: 1, position: 12.5 });
  });

  it('keeps the position inside the song, as browsers require', () => {
    const setPositionState = stubMediaSession();
    setMediaPosition(45, 30);
    setMediaPosition(-3, 30);
    expect(setPositionState.mock.calls.map((c) => c[0].position)).toEqual([30, 0]);
  });

  it('clears the progress when the duration is unknown', () => {
    const setPositionState = stubMediaSession();
    setMediaPosition(5, Number.NaN);
    setMediaPosition(5, 0);
    expect(setPositionState).toHaveBeenNthCalledWith(1);
    expect(setPositionState).toHaveBeenNthCalledWith(2);
  });

  it('does nothing in browsers without the API, and survives one that throws', () => {
    expect(() => setMediaPosition(1, 30)).not.toThrow();
    const setPositionState = stubMediaSession();
    setPositionState.mockImplementation(() => {
      throw new TypeError('bad state');
    });
    expect(() => setMediaPosition(1, 30)).not.toThrow();
  });
});
