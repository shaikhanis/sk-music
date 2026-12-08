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

export const UNAVAILABLE_MESSAGES = {
  preview_offer: 'Full song playback unavailable. Play 30-second preview?',
  not_configured: 'Full songs from YouTube need a free YOUTUBE_API_KEY on the server (see README → How to get free API keys). Pasted YouTube links still work.',
  quota_low: 'SK has used today’s free YouTube searches. Songs found before still play; new searches work again tomorrow.',
  rate_limited: 'Too many new song searches at once. Try again in a minute.',
  youtube_disabled: 'The only authorised version is on YouTube, and the YouTube player is turned off in Settings.',
  no_authorized_match: 'SK could not find an authorised recording of this song.',
  not_embeddable: 'The owner does not allow this video, or any alternate SK found, to play outside YouTube.',
  region_blocked: 'This recording is not available in your region.',
  not_found: 'This video is private, removed or does not exist.',
  network_error: 'The streaming provider could not be reached. Check your connection and try again.',
  quota_exceeded: 'Song lookups are paused for today (provider quota reached). Previously found songs still play.',
  media_error: 'The audio could not be played.',
  youtube_unreachable: 'The YouTube player could not be loaded.',
  unavailable: 'This recording is not available.',
};
