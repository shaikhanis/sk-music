import { playerActions, selectCurrentTrackId } from '../../features/player/playerSlice.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { catalogue } from '../engine.js';
import { createToneEngine } from './toneEngine.js';
import { bindMediaActions, setMediaMetadata, setMediaPlaybackState } from './mediaSession.js';

/**
 * The one playback service for the whole app.
 *
 * Redux says *what* should play; this service owns *how*: the playback clock, the audio
 * adapter and the Media Session. It is created once, outside React, so route changes and
 * re-renders never create extra players.
 *
 * Phase 1 adapter: a simulated clock plus an optional in-browser generated tone.
 * Phase 3 adds adapters for licensed direct streams (HTML Audio) and official embeds,
 * chosen per track from `track.playback.type` — callers do not change.
 */
const TICK_MS = 250;

let store = null;
let position = 0;
let duration = 0;
let lastTickAt = 0;
let timer = null;
let lastToken = -1;
let lastPlaying = false;
let lastToneSetting = null;
const listeners = new Set();
const tone = createToneEngine();

const emit = () => listeners.forEach((fn) => fn());

function currentTrack() {
  return catalogue.getTrack(selectCurrentTrackId(store.getState()));
}

function startClock() {
  if (timer) return;
  lastTickAt = performance.now();
  timer = setInterval(tick, TICK_MS);
}

function stopClock() {
  clearInterval(timer);
  timer = null;
}

function tick() {
  const now = performance.now();
  position = Math.min(duration, position + (now - lastTickAt) / 1000);
  lastTickAt = now;
  emit();
  if (duration > 0 && position >= duration) handleEnded();
}

function handleEnded() {
  const { repeat } = store.getState().player;
  if (repeat === 'one') {
    seek(0);
    const track = currentTrack();
    if (store.getState().settings.demoTone) tone.start(track);
    return;
  }
  store.dispatch(playerActions.next({ auto: true }));
  if (!store.getState().player.isPlaying) {
    position = 0;
    emit();
  }
}

function syncTone(state, track, restarted) {
  const wantTone = state.settings.demoTone && state.player.isPlaying && track;
  if (!wantTone) {
    if (restarted || !state.settings.demoTone) tone.stop();
    else tone.pause();
    return;
  }
  if (restarted || lastToneSetting === false) tone.start(track);
  else tone.resume();
}

function onStoreChange() {
  const state = store.getState();
  const { playToken, isPlaying, volume, muted } = state.player;
  const track = currentTrack();
  const restarted = playToken !== lastToken;
  const toneChanged = state.settings.demoTone !== lastToneSetting;

  if (restarted) {
    lastToken = playToken;
    position = 0;
    duration = track?.durationSec ?? 0;
    lastTickAt = performance.now();
    if (track) {
      setMediaMetadata({
        title: track.title,
        artist: catalogue.names(track.artistIds).join(', '),
        album: catalogue.getAlbum(track.albumId)?.title ?? 'Single',
      });
      // History is recorded only with the listener's consent (Settings → Privacy).
      // Deferred so the store is not re-entered while this subscriber runs.
      if (isPlaying && state.settings.rememberHistory) {
        const id = track.id;
        queueMicrotask(() => store.dispatch(libraryActions.recordPlay(id)));
      }
    }
    emit();
  }

  if (restarted || isPlaying !== lastPlaying || toneChanged) {
    if (isPlaying && track) startClock();
    else stopClock();
    syncTone(state, track, restarted);
    setMediaPlaybackState(isPlaying ? 'playing' : track ? 'paused' : 'none');
    lastPlaying = isPlaying;
    lastToneSetting = state.settings.demoTone;
  }

  tone.setVolume(muted ? 0 : volume);
}

export function seek(seconds) {
  position = Math.min(Math.max(0, seconds), duration);
  lastTickAt = performance.now();
  emit();
}

export const getPosition = () => position;
export const getDuration = () => duration;
export const isToneSupported = () => tone.supported;

export const playbackClock = {
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot: () => position,
};

/** "Previous" restarts the song after 3 seconds, like a physical player. */
export function previousOrRestart() {
  if (position > 3) seek(0);
  else store.dispatch(playerActions.previous());
}

export function initPlayback(appStore) {
  if (store) return;
  store = appStore;
  const state = store.getState();
  lastToken = state.player.playToken;
  lastToneSetting = state.settings.demoTone;
  duration = currentTrack()?.durationSec ?? 0;
  store.subscribe(onStoreChange);
  bindMediaActions({
    play: () => store.dispatch(playerActions.play()),
    pause: () => store.dispatch(playerActions.pause()),
    nexttrack: () => store.dispatch(playerActions.next()),
    previoustrack: previousOrRestart,
    seekto: (details) => seek(details.seekTime ?? 0),
  });
}
