import { createSlice } from '@reduxjs/toolkit';

const MAX_TRACKS = 400;
// A found source is kept 30 days (YouTube's API data limit), then looked up again. A failure is
// kept only as long as the server keeps its own (30 min): a new official upload is picked up soon.
export const RESOLUTION_TTL_MS = { resolved: 30 * 86_400_000, unavailable: 30 * 60_000 };

/**
 * Provider tracks (YouTube, Jamendo) the listener has met, plus which authorised source was
 * chosen for each catalogue song. Persisted so queues, likes and playlists survive reloads
 * and repeat plays do not spend provider quota.
 */
const streamsSlice = createSlice({
  name: 'streams',
  initialState: { tracks: {}, resolutions: {} },
  reducers: {
    addTracks(state, { payload: tracks }) {
      for (const t of tracks) if (t?.id) state.tracks[t.id] = t;
      const ids = Object.keys(state.tracks);
      if (ids.length > MAX_TRACKS) for (const id of ids.slice(0, ids.length - MAX_TRACKS)) delete state.tracks[id];
    },
    setResolution(state, { payload: { trackId, status, sourceId = null, why = null, reason = null } }) {
      state.resolutions[trackId] = { status, sourceId, why, reason, at: Date.now() };
    },
    forgetResolution(state, { payload: trackId }) {
      delete state.resolutions[trackId];
    },
    clearResolutions(state) {
      state.resolutions = {};
    },
  },
});

export const streamsActions = streamsSlice.actions;
export default streamsSlice.reducer;

/** Drops expired resolutions (e.g. on load). */
export function freshResolutions(resolutions = {}, now = Date.now()) {
  return Object.fromEntries(Object.entries(resolutions).filter(([, r]) => r && now - r.at < (RESOLUTION_TTL_MS[r.status] ?? 0)));
}
