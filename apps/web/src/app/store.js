import { combineReducers, configureStore } from '@reduxjs/toolkit';
import playerReducer from '../features/player/playerSlice.js';
import libraryReducer from '../features/library/librarySlice.js';
import settingsReducer from '../features/settings/settingsSlice.js';
import uiReducer from '../features/ui/uiSlice.js';
import familyReducer from '../features/family/familySlice.js';
import assistantReducer from '../features/assistant/assistantSlice.js';
import adminReducer from '../features/admin/adminSlice.js';
import streamsReducer from '../features/streams/streamsSlice.js';
import playbackReducer from '../features/playback/playbackSlice.js';
import authReducer from '../features/auth/authSlice.js';
import { accountSync } from '../features/auth/accountSync.js';
import { catalogue } from '../services/engine.js';
import { loadState, saveState } from './persistence.js';

const rootReducer = combineReducers({
  player: playerReducer,
  library: libraryReducer,
  settings: settingsReducer,
  ui: uiReducer,
  family: familyReducer,
  assistant: assistantReducer,
  admin: adminReducer,
  streams: streamsReducer,
  playback: playbackReducer,
  auth: authReducer,
});

/** Creates a store. `persist` is off in tests so they start from clean demo state. */
export function createAppStore({ persist = true, preloadedState } = {}) {
  const defaults = rootReducer(undefined, { type: '@@sk/init' });
  let initial = preloadedState ?? (persist ? loadState(defaults) : undefined);
  if (initial?.streams) {
    // Provider tracks are re-validated by the catalogue; anything invalid is dropped from the queue.
    catalogue.registerExternalTracks(Object.values(initial.streams.tracks));
    const known = (id) => Boolean(catalogue.getTrack(id));
    const { player } = initial;
    if (player?.queue?.some((id) => !known(id))) {
      const current = player.queue[player.index];
      const queue = player.queue.filter(known);
      initial = { ...initial, player: { ...player, queue, baseQueue: player.baseQueue.filter(known), index: known(current) ? queue.indexOf(current) : queue.length ? 0 : -1 } };
    }
  }
  const store = configureStore({ reducer: rootReducer, preloadedState: initial, middleware: (gdm) => gdm().prepend(accountSync.middleware) });
  if (persist) {
    let timer = null;
    store.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => saveState(store.getState()), 400);
    });
  }
  return store;
}
