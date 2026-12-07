import { useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { selectCurrentTrackId } from '../features/player/playerSlice.js';
import { catalogue } from '../services/engine.js';
import { playbackClock } from '../services/playback/playbackService.js';

/** Current playback position in seconds, updated ~4×/s without touching Redux. */
export function usePlaybackPosition() {
  return useSyncExternalStore(playbackClock.subscribe, playbackClock.getSnapshot, () => 0);
}

export function useCurrentTrack() {
  const id = useSelector(selectCurrentTrackId);
  return id ? catalogue.getTrack(id) : null;
}
