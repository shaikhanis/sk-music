import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { playerActions } from '../features/player/playerSlice.js';
import { uiActions } from '../features/ui/uiSlice.js';
import { previousOrRestart } from '../services/playback/playbackService.js';

const isTyping = (el) => el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
const isInteractive = (el) => el && ['BUTTON', 'A', 'SUMMARY'].includes(el.tagName);

/**
 * Space play/pause · Shift+→ next · Shift+← previous · M mute · K talk to SK · / search (in CommandBar).
 * Ignored while typing, and Space is left to buttons/links that have focus.
 */
export function useGlobalShortcuts() {
  const dispatch = useDispatch();
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[aria-modal="true"]') && e.key !== ' ') return;
      if (e.key === ' ' && !isInteractive(e.target) && e.target.getAttribute?.('role') !== 'switch') {
        e.preventDefault();
        dispatch(playerActions.togglePlay());
      } else if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        dispatch(playerActions.next());
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        previousOrRestart();
      } else if (e.key === 'm' || e.key === 'M') {
        dispatch(playerActions.setMuted());
      } else if (e.key === 'k' || e.key === 'K') {
        // Keyboard way to wake SK: opens the assistant with its text box focused.
        e.preventDefault();
        dispatch(uiActions.setAssistantOpen(true));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);
}
