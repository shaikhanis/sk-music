import { createSlice, nanoid } from '@reduxjs/toolkit';

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [],
    addToPlaylist: null,
    assistantOpen: false,
    // Wide screens: the Now Playing panel on the right (the listener can hide it).
    nowPlayingPanel: typeof localStorage === 'undefined' || localStorage.getItem('sk.panel') !== 'off',
  },
  reducers: {
    showToast: {
      reducer(state, { payload }) {
        state.toasts = [...state.toasts.slice(-2), payload];
      },
      // sticky: stays until the listener dismisses it (used for one-time notes).
      prepare(message, tone = 'info', { sticky = false } = {}) {
        return { payload: { id: nanoid(6), message, tone, sticky } };
      },
    },
    dismissToast(state, { payload: id }) {
      state.toasts = state.toasts.filter((t) => t.id !== id);
    },
    openAddToPlaylist(state, { payload: trackIds }) {
      state.addToPlaylist = { trackIds };
    },
    closeAddToPlaylist(state) {
      state.addToPlaylist = null;
    },
    setNowPlayingPanel(state, { payload }) {
      state.nowPlayingPanel = typeof payload === 'boolean' ? payload : !state.nowPlayingPanel;
      try {
        localStorage.setItem('sk.panel', state.nowPlayingPanel ? 'on' : 'off');
      } catch {
        // private mode: the choice lasts for this visit only
      }
    },
    setAssistantOpen(state, { payload }) {
      state.assistantOpen = typeof payload === 'boolean' ? payload : !state.assistantOpen;
    },
  },
});

export const uiActions = uiSlice.actions;
export const { showToast } = uiSlice.actions;
export default uiSlice.reducer;
