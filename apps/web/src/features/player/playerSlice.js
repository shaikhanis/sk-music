import { createSlice } from '@reduxjs/toolkit';

/**
 * Player state: what is queued and what the listener asked for.
 * Playback position lives in the playback service (high-frequency, outside Redux).
 * `playToken` increments whenever a track must (re)start from the beginning.
 */
const initialState = {
  queue: [],
  baseQueue: [],
  index: -1,
  isPlaying: false,
  shuffle: false,
  repeat: 'off',
  volume: 0.8,
  muted: false,
  context: null,
  playToken: 0,
  queueOpen: false,
  fullscreen: false,
  suggestedIds: [], // songs SK added so the music keeps going (shown as "Picked by SK")
  picked: false, // the current song was chosen with Previous or from the queue: never skipped over
};

function shuffled(list, keepFirst) {
  const rest = list.filter((id) => id !== keepFirst);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return keepFirst ? [keepFirst, ...rest] : rest;
}

const unique = (ids) => ids.filter((id, i) => ids.indexOf(id) === i);

const playerSlice = createSlice({
  name: 'player',
  initialState,
  reducers: {
    playTracks(state, { payload: { trackIds, startIndex = 0, context = null } }) {
      const list = unique(trackIds);
      if (!list.length) return;
      const start = list[Math.min(Math.max(startIndex, 0), list.length - 1)];
      state.baseQueue = list;
      state.queue = state.shuffle ? shuffled(list, start) : list;
      state.index = state.queue.indexOf(start);
      state.isPlaying = true;
      state.context = context;
      state.suggestedIds = [];
      state.playToken += 1;
      state.picked = false;
    },
    togglePlay(state) {
      if (state.index >= 0) state.isPlaying = !state.isPlaying;
    },
    play(state) {
      if (state.index >= 0) state.isPlaying = true;
    },
    pause(state) {
      state.isPlaying = false;
    },
    next(state, { payload } = {}) {
      if (state.index < 0) return;
      const auto = payload?.auto ?? false;
      if (state.index < state.queue.length - 1) {
        state.index += 1;
      } else if (state.repeat === 'all' || !auto) {
        state.index = 0;
        if (auto || state.repeat === 'all') state.isPlaying = true;
      } else {
        state.isPlaying = false;
        return;
      }
      state.playToken += 1;
      state.picked = false;
      if (!auto) state.isPlaying = true;
    },
    previous(state) {
      if (state.index < 0) return;
      state.index = state.index > 0 ? state.index - 1 : state.repeat === 'all' ? state.queue.length - 1 : 0;
      state.isPlaying = true;
      state.playToken += 1;
      // Going back (or tapping a song in the queue) picks that song: it is never skipped over.
      state.picked = true;
    },
    restart(state) {
      state.playToken += 1;
      state.isPlaying = true;
    },
    jumpTo(state, { payload: position }) {
      if (position >= 0 && position < state.queue.length) {
        state.index = position;
        state.isPlaying = true;
        state.playToken += 1;
        state.picked = true;
      }
    },
    toggleShuffle(state, { payload } = {}) {
      const enable = typeof payload === 'boolean' ? payload : !state.shuffle;
      if (enable === state.shuffle) return;
      const current = state.queue[state.index];
      state.shuffle = enable;
      if (enable) {
        state.baseQueue = [...state.queue];
        state.queue = shuffled(state.queue, current);
        state.index = current ? 0 : -1;
      } else {
        const restored = state.baseQueue.length ? unique([...state.baseQueue, ...state.queue]) : state.queue;
        state.queue = restored;
        state.index = current ? restored.indexOf(current) : -1;
      }
    },
    setRepeat(state, { payload }) {
      if (['off', 'all', 'one'].includes(payload)) state.repeat = payload;
    },
    cycleRepeat(state) {
      state.repeat = { off: 'all', all: 'one', one: 'off' }[state.repeat];
    },
    setVolume(state, { payload }) {
      state.volume = Math.min(1, Math.max(0, payload));
      if (state.volume > 0) state.muted = false;
    },
    nudgeVolume(state, { payload: delta }) {
      state.volume = Math.round(Math.min(1, Math.max(0, state.volume + delta)) * 100) / 100;
      state.muted = false;
    },
    setMuted(state, { payload }) {
      state.muted = typeof payload === 'boolean' ? payload : !state.muted;
    },
    addToQueue(state, { payload: trackIds }) {
      const additions = trackIds.filter((id) => !state.queue.slice(state.index + 1).includes(id));
      state.queue.push(...additions);
      state.baseQueue.push(...additions);
      if (state.index < 0 && state.queue.length) state.index = 0;
    },
    /** Songs SK picked to follow the queue, so music keeps going until the listener stops it. */
    appendSuggestions(state, { payload: trackIds }) {
      const additions = unique(trackIds).filter((id) => !state.queue.slice(state.index).includes(id));
      state.queue.push(...additions);
      state.baseQueue.push(...additions);
      state.suggestedIds = unique([...state.suggestedIds, ...additions]).slice(-100);
    },
    playNext(state, { payload: trackIds }) {
      const insertAt = state.index + 1;
      const cleaned = state.queue.filter((id, i) => i <= state.index || !trackIds.includes(id));
      cleaned.splice(insertAt, 0, ...trackIds.filter((id) => id !== state.queue[state.index]));
      state.queue = cleaned;
      state.baseQueue = unique([...state.baseQueue, ...trackIds]);
      if (state.index < 0) state.index = 0;
    },
    removeFromQueue(state, { payload: position }) {
      if (position === state.index || position < 0 || position >= state.queue.length) return;
      const [removed] = state.queue.splice(position, 1);
      state.baseQueue = state.baseQueue.filter((id) => id !== removed);
      if (position < state.index) state.index -= 1;
    },
    moveInQueue(state, { payload: { from, to } }) {
      if (from === to || from < 0 || to < 0 || from >= state.queue.length || to >= state.queue.length) return;
      const current = state.queue[state.index];
      const [moved] = state.queue.splice(from, 1);
      state.queue.splice(to, 0, moved);
      state.index = state.queue.indexOf(current);
    },
    clearUpcoming(state) {
      state.queue = state.queue.slice(0, state.index + 1);
      state.baseQueue = [...state.queue];
      state.suggestedIds = [];
    },
    setQueueOpen(state, { payload }) {
      state.queueOpen = typeof payload === 'boolean' ? payload : !state.queueOpen;
    },
    setFullscreen(state, { payload }) {
      state.fullscreen = typeof payload === 'boolean' ? payload : !state.fullscreen;
    },
  },
});

export const playerActions = playerSlice.actions;
export default playerSlice.reducer;

export const selectCurrentTrackId = (state) => state.player.queue[state.player.index] ?? null;
export const selectUpcoming = (state) => state.player.queue.slice(state.player.index + 1);
