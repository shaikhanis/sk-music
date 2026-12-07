import { createSlice, nanoid } from '@reduxjs/toolkit';

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [],
    addToPlaylist: null,
    assistantOpen: false,
  },
  reducers: {
    showToast: {
      reducer(state, { payload }) {
        state.toasts = [...state.toasts.slice(-2), payload];
      },
      prepare(message, tone = 'info') {
        return { payload: { id: nanoid(6), message, tone } };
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
    setAssistantOpen(state, { payload }) {
      state.assistantOpen = typeof payload === 'boolean' ? payload : !state.assistantOpen;
    },
  },
});

export const uiActions = uiSlice.actions;
export const { showToast } = uiSlice.actions;
export default uiSlice.reducer;
