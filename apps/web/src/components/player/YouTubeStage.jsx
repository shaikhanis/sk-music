import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { GripHorizontal, Maximize2, Minimize2, X } from 'lucide-react';
import { registerYouTubeHost, stopPlayback } from '../../services/playback/playbackService.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { videoSlot } from './videoSlot.js';

const VISIBLE = new Set(['loading', 'buffering', 'playing', 'paused', 'ended']);
const CORNERS = ['br', 'bl', 'tr', 'tl'];
const PREFS_KEY = 'sk.ytCard';
const NOTE_KEY = 'sk.ytBackgroundNote';

function readPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
    return { corner: CORNERS.includes(p.corner) ? p.corner : 'br', mini: Boolean(p.mini) };
  } catch {
    return { corner: 'br', mini: false };
  }
}
function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // private mode: the choice lasts for this visit
  }
}

/** Phones and tablets: where YouTube embeds pause in the background. */
const touchDevice = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

/**
 * Keeps the stage exactly over the slot in the Now Playing sheet, every frame while the sheet is
 * open, so it follows the slide-in animation and a swipe-down drag. Writes styles directly (no
 * React render per frame).
 */
function useFollowSlot(stageRef, slot) {
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!slot || !stage) return undefined;
    let frame = 0;
    let last = '';
    const follow = () => {
      const r = slot.getBoundingClientRect();
      const key = `${r.top}|${r.left}|${r.width}|${r.height}`;
      if (key !== last) {
        last = key;
        Object.assign(stage.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(frame);
      Object.assign(stage.style, { top: '', left: '', width: '', height: '' });
    };
  }, [stageRef, slot]);
}

/**
 * Drag the floating card by its handle; on release it snaps to the nearest corner. Pointer
 * events only (touch, pen and mouse), with the movement applied as a transform.
 */
function useDragToCorner(stageRef, handleRef, enabled, onCorner) {
  useEffect(() => {
    const stage = stageRef.current;
    const handle = handleRef.current;
    if (!enabled || !stage || !handle) return undefined;
    let start = null;
    const onDown = (e) => {
      if (e.target.closest('button')) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      handle.setPointerCapture?.(e.pointerId);
      stage.classList.add('is-dragging');
    };
    const onMove = (e) => {
      if (!start || e.pointerId !== start.id) return;
      stage.style.transform = `translate(${e.clientX - start.x}px, ${e.clientY - start.y}px)`;
    };
    const onUp = (e) => {
      if (!start || e.pointerId !== start.id) return;
      start = null;
      const r = stage.getBoundingClientRect();
      stage.style.transform = '';
      stage.classList.remove('is-dragging');
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      onCorner(`${cy < window.innerHeight / 2 ? 't' : 'b'}${cx < window.innerWidth / 2 ? 'l' : 'r'}`);
    };
    handle.addEventListener('pointerdown', onDown);
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
    return () => {
      handle.removeEventListener('pointerdown', onDown);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
  }, [stageRef, handleRef, enabled, onCorner]);
}

/**
 * The official YouTube player: ONE instance, created once into `hostRef` and never re-parented
 * (moving an iframe reloads it). While a YouTube song is active it is always on screen:
 * - Now Playing open: over the sheet's 16:9 video slot, at full width;
 * - otherwise: a floating video card (never smaller than 200×200 px), above the mini player and
 *   below the top bar, that can be dragged to any corner and made smaller, but not removed while
 *   the song plays. Nothing in SK is ever drawn over it. When paused it can be closed.
 */
export function YouTubeStage() {
  const dispatch = useDispatch();
  const hostRef = useRef(null);
  const stageRef = useRef(null);
  const handleRef = useRef(null);
  const playback = useSelector((s) => s.playback);
  const sheetOpen = useSelector((s) => s.player.fullscreen);
  const slot = useSyncExternalStore(videoSlot.subscribe, videoSlot.get, () => null);
  const [prefs, setPrefs] = useState(readPrefs);
  const inSlot = Boolean(sheetOpen && slot);
  const visible = playback.playbackType === 'youtube_embed' && VISIBLE.has(playback.status);
  const paused = playback.status === 'paused' || playback.status === 'ended';
  // The browser blocked autoplay (iPhone Safari and others): only a tap on YouTube's own player starts it.
  const needsTap = visible && playback.needsGesture;

  const setHost = useCallback((el) => {
    hostRef.current = el;
    if (el) registerYouTubeHost(el);
  }, []);

  const update = useCallback((patch) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);
  const onCorner = useCallback((corner) => update({ corner }), [update]);

  useFollowSlot(stageRef, inSlot ? slot : null);
  useDragToCorner(stageRef, handleRef, visible && !inSlot, onCorner);

  useEffect(() => {
    document.documentElement.classList.toggle('sk-has-video', visible && !inSlot);
    return () => document.documentElement.classList.remove('sk-has-video');
  }, [visible, inSlot]);

  // Once, on phones: YouTube pauses with the screen off; free songs keep playing.
  useEffect(() => {
    if (!visible || playback.status !== 'playing' || !touchDevice()) return;
    try {
      if (localStorage.getItem(NOTE_KEY)) return;
      localStorage.setItem(NOTE_KEY, '1');
    } catch {
      return;
    }
    dispatch(showToast('YouTube songs pause when the screen turns off; free songs keep playing.', 'info', { sticky: true }));
  }, [visible, playback.status, dispatch]);

  const close = () => {
    stopPlayback();
    dispatch(playerActions.pause());
  };

  const classes = ['sk-yt-stage', inSlot ? 'is-in-slot' : `is-floating is-${prefs.corner}`, prefs.mini && !inSlot ? 'is-mini' : '', needsTap ? 'needs-tap' : ''].filter(Boolean).join(' ');

  return (
    <section ref={stageRef} className={classes} hidden={!visible} aria-label="Video player" data-testid="youtube-stage">
      {!inSlot && (
        <header className="sk-yt-stage__head" ref={handleRef}>
          <GripHorizontal size={16} aria-hidden="true" className="sk-yt-stage__grip" />
          <span className="sk-yt-stage__hint sk-truncate">{needsTap ? 'Tap ▶ on the video to start' : 'Drag to move'}</span>
          <button type="button" className="sk-yt-stage__btn" onClick={() => update({ mini: !prefs.mini })} aria-label={prefs.mini ? 'Make the video bigger' : 'Make the video smaller'}>
            {prefs.mini ? <Maximize2 size={14} aria-hidden="true" /> : <Minimize2 size={14} aria-hidden="true" />}
          </button>
          {paused && (
            <button type="button" className="sk-yt-stage__btn" onClick={close} aria-label="Close the video">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </header>
      )}
      <div className="sk-yt-stage__frame" ref={setHost} />
    </section>
  );
}
