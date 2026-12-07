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
