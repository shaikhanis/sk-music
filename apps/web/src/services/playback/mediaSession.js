/** Thin, feature-detected wrapper around the Media Session API. */
const supported = () => typeof navigator !== 'undefined' && 'mediaSession' in navigator;

export function setMediaMetadata({ title, artist, album, artwork = [] }) {
  if (!supported() || typeof window.MediaMetadata !== 'function') return;
  navigator.mediaSession.metadata = new window.MediaMetadata({ title, artist, album, artwork });
}

export function setMediaPlaybackState(state) {
  if (supported()) navigator.mediaSession.playbackState = state;
}

export function bindMediaActions(handlers) {
  if (!supported()) return;
  for (const [action, handler] of Object.entries(handlers)) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Some browsers do not support every action; ignoring keeps the rest working.
    }
  }
}

/** Lock-screen progress. Only meaningful for audio the page itself plays (direct audio). */
export function setMediaPosition(position, duration) {
  if (!supported() || typeof navigator.mediaSession.setPositionState !== 'function') return;
  try {
    if (!(duration > 0) || !Number.isFinite(duration)) {
      navigator.mediaSession.setPositionState();
      return;
    }
    navigator.mediaSession.setPositionState({ duration, playbackRate: 1, position: Math.min(Math.max(0, position || 0), duration) });
  } catch {
    // Older browsers reject some values; progress then simply is not shown.
  }
}
