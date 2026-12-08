import { createSlice } from '@reduxjs/toolkit';

export const DEFAULT_SETTINGS = {
  displayName: 'Guest Listener',
  avatarHue: 265,
  theme: 'dark',
  motion: 'system',
  allowYouTube: true, // official YouTube embedded player (privacy-enhanced youtube-nocookie.com)
  rememberHistory: true,
  rememberSearches: true,
  personalised: true,
  autoplay: true,
  smartContinue: true, // when the queue ends, add songs like the ones played, liked and not skipped
  voiceLanguage: 'en-IN', // speech recognition language: en-IN or hi-IN
  preferredLanguages: ['hindi', 'english'],
  favouriteGenres: ['bollywood', 'sufi'],
  currentMood: 'romantic',
  voiceConsent: false, // the listener agreed to the browser speech-service notice (this device only)
  allowPreviews: true, // Apple's labelled 30-second preview when no full-length source exists
  autoPreview: false, // play that preview without asking (off: SK asks "Play 30-second preview?")
  preferBackgroundAudio: false, // prefer audio files (keep playing with the screen off) over the YouTube video
  speakReplies: true, // SK reads its answers aloud (browser speech synthesis)
  handsFree: false, // listen for "Hey SK" while this tab is open and visible (opt-in, shows an indicator)
  discoveryCountry: 'IN', // which Apple storefront to search beyond the SK catalogue: IN, PK, US, GB, AE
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
