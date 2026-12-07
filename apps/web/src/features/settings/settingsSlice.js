import { createSlice } from '@reduxjs/toolkit';

export const DEFAULT_SETTINGS = {
  displayName: 'Guest Listener',
  avatarHue: 265,
  theme: 'dark',
  motion: 'system',
  allowYouTube: true, // official YouTube embedded player (privacy-enhanced youtube-nocookie.com)
  rememberHistory: true,
  personalised: true,
  preferredLanguages: ['hindi', 'english'],
  favouriteGenres: ['bollywood', 'sufi'],
  currentMood: 'romantic',
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState: DEFAULT_SETTINGS,
  reducers: {
    updateSettings(state, { payload }) {
      for (const [key, value] of Object.entries(payload)) {
        if (key in DEFAULT_SETTINGS) state[key] = value;
      }
      state.displayName = String(state.displayName).trim().slice(0, 40) || DEFAULT_SETTINGS.displayName;
    },
    toggleListValue(state, { payload: { key, value } }) {
      if (!Array.isArray(state[key])) return;
      state[key] = state[key].includes(value) ? state[key].filter((v) => v !== value) : [...state[key], value];
    },
    resetSettings() {
      return DEFAULT_SETTINGS;
    },
  },
});

export const settingsActions = settingsSlice.actions;
export default settingsSlice.reducer;
