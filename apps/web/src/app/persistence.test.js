import { describe, expect, it } from 'vitest';
import { createAppStore } from './store.js';
import { saveState } from './persistence.js';

const KEY = 'sk-music-universe/v1';

describe('local persistence', () => {
  it('round-trips library and settings', () => {
    const store = createAppStore({ persist: false });
    store.dispatch({ type: 'settings/updateSettings', payload: { displayName: 'Asha' } });
    saveState(store.getState());
    const restored = createAppStore();
    expect(restored.getState().settings.displayName).toBe('Asha');
  });

  it('never restores a playing state', () => {
    const store = createAppStore({ persist: false });
    store.dispatch({ type: 'player/playTracks', payload: { trackIds: ['lag-ja-gale'] } });
    saveState(store.getState());
    expect(createAppStore().getState().player.isPlaying).toBe(false);
  });

  it('drops values whose type does not match the defaults', () => {
    window.localStorage.setItem(KEY, JSON.stringify({ settings: { displayName: { evil: true }, theme: 42, allowYouTube: false }, library: { likedTrackIds: 'nope' } }));
    const s = createAppStore().getState();
    expect(s.settings.displayName).toBe('Guest Listener');
    expect(s.settings.theme).toBe('dark');
    expect(s.settings.allowYouTube).toBe(false);
    expect(Array.isArray(s.library.likedTrackIds)).toBe(true);
  });

  it('survives corrupt JSON', () => {
    window.localStorage.setItem(KEY, '{not json');
    expect(() => createAppStore()).not.toThrow();
    expect(createAppStore().getState().settings.theme).toBe('dark');
  });
});
