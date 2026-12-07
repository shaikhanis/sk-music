import { createSlice } from '@reduxjs/toolkit';

/**
 * Feature flags. They are stored in this browser (an operator's preview switches), not on the
 * server; `locked` explains why a feature cannot be turned on yet.
 */
export const FEATURE_FLAGS = [
  { id: 'moodEngine', label: 'Smart Mood Engine', description: 'Mood, language, energy and era based mixes.', defaultOn: true },
  { id: 'hiddenGems', label: 'Hidden Gems on Home', description: 'Surface lesser-played tracks.', defaultOn: true },
  { id: 'familyRooms', label: 'Family Music Room (guest demo)', description: 'The sample family room guests see. Signed-in family groups are always on.', defaultOn: true },
  { id: 'voiceInput', label: 'Voice input', description: 'Tap-to-talk in Ask SK using the browser’s speech recognition (English and Hindi).', defaultOn: true },
  { id: 'llmIntents', label: 'Server AI interpretation', description: 'Send Ask SK requests to the server, which uses OpenAI when configured and validates every action. Off keeps interpretation on this device.', defaultOn: true },
  { id: 'personalUploads', label: 'Personal audio uploads', description: 'Upload your own recordings.', locked: 'Blocked: needs private object storage, malware scanning and a copyright/takedown process.' },
];

/** Sample moderation items — illustrative only. */
const MODERATION = [
  { id: 'mod-1', type: 'Playlist title', detail: 'Family playlist title flagged by keyword filter', reporter: 'Automated filter', status: 'open' },
  { id: 'mod-2', type: 'Attribution', detail: 'Track credits incomplete for 1 upload', reporter: 'Attribution check', status: 'open' },
  { id: 'mod-3', type: 'Profile image', detail: 'Avatar replaced with initials after review', reporter: 'Member report', status: 'resolved' },
];

const adminSlice = createSlice({
  name: 'admin',
  initialState: {
    flags: Object.fromEntries(FEATURE_FLAGS.map((f) => [f.id, Boolean(f.defaultOn) && !f.locked])),
    moderation: MODERATION,
  },
  reducers: {
    toggleFlag(state, { payload }) {
      if (payload in state.flags) state.flags[payload] = !state.flags[payload];
    },
    setModerationStatus(state, { payload: { id, status } }) {
      const item = state.moderation.find((m) => m.id === id);
      if (item && ['open', 'resolved', 'dismissed'].includes(status)) item.status = status;
    },
  },
});

export const adminActions = adminSlice.actions;
export default adminSlice.reducer;
