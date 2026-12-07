import { useCallback } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { playerActions } from '../features/player/playerSlice.js';
import { libraryActions } from '../features/library/librarySlice.js';
import { showToast, uiActions } from '../features/ui/uiSlice.js';
import { catalogue } from '../services/engine.js';

/** Shared actions for any track, list or collection, so every surface behaves the same. */
export function useTrackActions() {
  const dispatch = useDispatch();
  const store = useStore();

  const playList = useCallback(
    (trackIds, startIndex = 0, context = null) => {
      if (!trackIds?.length) {
        dispatch(showToast('Nothing to play here yet.', 'warning'));
        return;
      }
      dispatch(playerActions.playTracks({ trackIds, startIndex, context }));
    },
    [dispatch],
  );

  /** Plays the list, or toggles pause when that same list/track is already current. */
  const playOrToggle = useCallback(
    (trackIds, startIndex = 0, context = null) => {
      const { player } = store.getState();
      const current = player.queue[player.index];
      const sameContext = context && player.context?.type === context.type && player.context?.id === context.id;
      if (current && current === trackIds[startIndex] && (sameContext || !context)) {
        dispatch(playerActions.togglePlay());
        return;
      }
      if (sameContext && startIndex === 0 && current && trackIds.includes(current)) {
        dispatch(playerActions.togglePlay());
        return;
      }
      playList(trackIds, startIndex, context);
    },
    [dispatch, playList, store],
  );

  const toggleLike = useCallback(
    (trackId) => {
      const liked = store.getState().library.likedTrackIds.includes(trackId);
      dispatch(libraryActions.toggleLike(trackId));
      const title = catalogue.getTrack(trackId)?.title ?? 'Track';
      dispatch(showToast(liked ? `Removed “${title}” from Liked Songs` : `Added “${title}” to Liked Songs`, liked ? 'info' : 'success'));
    },
    [dispatch, store],
  );

  const addToQueue = useCallback(
    (trackIds) => {
      dispatch(playerActions.addToQueue(trackIds));
      dispatch(showToast(trackIds.length === 1 ? `Added “${catalogue.getTrack(trackIds[0])?.title}” to the queue` : `Added ${trackIds.length} songs to the queue`, 'success'));
    },
    [dispatch],
  );

  const playNext = useCallback(
    (trackIds) => {
      dispatch(playerActions.playNext(trackIds));
      dispatch(showToast(trackIds.length === 1 ? `“${catalogue.getTrack(trackIds[0])?.title}” plays next` : `${trackIds.length} songs play next`, 'success'));
    },
    [dispatch],
  );

  const openAddToPlaylist = useCallback((trackIds) => dispatch(uiActions.openAddToPlaylist(trackIds)), [dispatch]);

  /** Copies an in-app link. Real public share links need accounts (Phase 4). */
  const share = useCallback(
    async (path, label) => {
      const url = `${window.location.origin}${path}`;
      try {
        await navigator.clipboard.writeText(url);
        dispatch(showToast(`Link to “${label}” copied`, 'success'));
      } catch {
        dispatch(showToast(`Copy this link: ${url}`, 'info'));
      }
    },
    [dispatch],
  );

  return { playList, playOrToggle, toggleLike, addToQueue, playNext, openAddToPlaylist, share };
}
