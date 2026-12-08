import { useEffect, useRef, useState } from 'react';
import { registerStreamTracks } from '../services/playback/playbackService.js';

/**
 * Loads one answer from SK's /api/discover for `key` (null = not yet). Songs in the answer are
 * registered with the player, so they can be queued like catalogue songs; `ids` lists them.
 * The answer is metadata only: each song still goes through the source resolver when played.
 *
 * @param {string|null} key changes when a different answer is wanted
 * @param {() => Promise<{ok: boolean, data?: object, error?: object}>} load
 */
export function useDiscover(key, load) {
  const [state, setState] = useState({ key: null, status: 'loading', data: null, ids: [], error: null });
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    loadRef.current().then((res) => {
      if (!live) return;
      if (!res?.ok) {
        setState({ key, status: 'error', data: null, ids: [], error: res?.error ?? null });
        return;
      }
      const songs = Array.isArray(res.data?.songs) ? res.data.songs : [];
      setState({ key, status: 'ready', data: res.data, ids: registerStreamTracks(songs), error: null });
    });
    return () => {
      live = false;
    };
  }, [key]);

  if (!key) return { status: 'idle', data: null, ids: [], error: null };
  return state.key === key ? state : { status: 'loading', data: null, ids: [], error: null };
}

/** True once the element has come near the viewport (shelves load only when they will be seen). */
export function useInView(rootMargin = '400px') {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen, rootMargin]);
  return [ref, seen];
}

/** Plain-language reason a discovery request failed. */
export function discoverErrorText(error) {
  switch (error?.code) {
    case 'rate_limited':
      return 'Apple’s catalogue is busy right now. Try again in a minute.';
    case 'not_found':
      return 'Apple’s catalogue has nothing under this link.';
    case 'not_configured':
    case 'network_error':
      return 'SK’s discovery service could not be reached. Songs in the SK catalogue still work.';
    default:
      return 'Apple’s catalogue did not answer. Try again in a moment.';
  }
}
