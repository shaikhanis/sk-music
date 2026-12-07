import { combineReducers, configureStore } from '@reduxjs/toolkit';
import playerReducer from '../features/player/playerSlice.js';
import libraryReducer from '../features/library/librarySlice.js';
import settingsReducer from '../features/settings/settingsSlice.js';
import uiReducer from '../features/ui/uiSlice.js';
import familyReducer from '../features/family/familySlice.js';
import assistantReducer from '../features/assistant/assistantSlice.js';
import adminReducer from '../features/admin/adminSlice.js';
import { loadState, saveState } from './persistence.js';

const rootReducer = combineReducers({
  player: playerReducer,
  library: libraryReducer,
  settings: settingsReducer,
  ui: uiReducer,
  family: familyReducer,
  assistant: assistantReducer,
  admin: adminReducer,
});

/** Creates a store. `persist` is off in tests so they start from clean demo state. */
export function createAppStore({ persist = true, preloadedState } = {}) {
  const defaults = rootReducer(undefined, { type: '@@sk/init' });
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloadedState ?? (persist ? loadState(defaults) : undefined),
  });
  if (persist) {
    let timer = null;
    store.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => saveState(store.getState()), 400);
    });
  }
  return store;
}
