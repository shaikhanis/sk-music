import { createSlice } from '@reduxjs/toolkit';

export const FEATURE_FLAGS = [
  { id: 'moodEngine', label: 'Smart Mood Engine', description: 'Mood, language, energy and era based mixes.', phase: 1 },
  { id: 'hiddenGems', label: 'Hidden Gems on Home', description: 'Surface lesser-played tracks.', phase: 1 },
  { id: 'familyRooms', label: 'Family Music Room', description: 'Shared playlists and member permissions.', phase: 1 },
  { id: 'voiceInput', label: 'Voice input (speech recognition)', description: 'Needs consent flow and speech provider review.', phase: 5 },
  { id: 'llmIntents', label: 'LLM intent interpretation', description: 'Server-side model behind the validated command schema.', phase: 5 },
  { id: 'personalUploads', label: 'Personal audio uploads', description: 'Private object storage with signed URLs.', phase: 4 },
  { id: 'youtubeEmbed', label: 'YouTube official embed', description: 'Requires API key and terms review.', phase: 3 },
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
    flags: Object.fromEntries(FEATURE_FLAGS.map((f) => [f.id, f.phase === 1])),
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
