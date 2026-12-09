import { createSlice } from '@reduxjs/toolkit';

/**
 * What the player is actually doing right now, reported by the playback controller.
 * status: idle · resolving · loading · buffering · playing · paused · stopped · ended · unavailable
 */
export const initialPlayback = {
  status: 'idle',
  trackId: null,
  sourceId: null,
  provider: null,
  playbackType: null,
  reason: null,
  message: null,
  why: null,
  needsGesture: false,
};

const playbackSlice = createSlice({
  name: 'playback',
  initialState: initialPlayback,
  reducers: {
    setPlayback(state, { payload }) {
      return { ...state, ...payload };
    },
    resetPlayback() {
      return initialPlayback;
    },
  },
});

export const playbackActions = playbackSlice.actions;
export default playbackSlice.reducer;

/** Short, friendly lines for listeners. Technical reasons stay in `reason` (admin and logs only). */
export const UNAVAILABLE_MESSAGES = {
  not_configured: 'We couldn’t find a full version of this song.',
  no_authorized_match: 'We couldn’t find a full version of this song.',
  quota_low: 'We’ve reached today’s limit for finding new songs. Songs you’ve played before still work.',
  quota_exceeded: 'We’ve reached today’s limit for finding new songs. Songs you’ve played before still work.',
  rate_limited: 'Lots of requests right now. Try again in a minute.',
  youtube_disabled: 'This song plays through YouTube, which is turned off in Settings.',
  not_embeddable: 'This version can’t be played here.',
  region_blocked: 'This song isn’t available where you are.',
  not_found: 'This version is no longer available.',
  network_error: 'Check your connection and try again.',
  media_error: 'Something went wrong while playing this song.',
  youtube_unreachable: 'The video player couldn’t load. Check your connection.',
  unavailable: 'This song can’t be played right now.',
};
