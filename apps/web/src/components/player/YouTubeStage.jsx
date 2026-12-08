import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { MonitorPlay, X } from 'lucide-react';
import { registerYouTubeHost, stopPlayback } from '../../services/playback/playbackService.js';
import { videoSlot } from './videoSlot.js';

const VISIBLE = new Set(['loading', 'buffering', 'playing', 'paused', 'ended']);

function useSlotRect(slot) {
  const [rect, setRect] = useState(null);
  useLayoutEffect(() => {
    if (!slot) return undefined;
    const measure = () => {
      const r = slot.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    measure();
    // The full-screen player animates in with a transform, which ResizeObserver does not see.
    const timers = [60, 220, 450].map((ms) => setTimeout(measure, ms));
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(slot);
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => {
      timers.forEach(clearTimeout);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      document.removeEventListener('scroll', measure, true);
    };
  }, [slot]);
  return slot ? rect : null;
}

/** Phones and tablets: where YouTube embeds pause in the background (a small note says so). */
const touchDevice = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

/**
 * The official YouTube player, always visible while a YouTube source is active.
 * Floating card above the player dock; over the artwork area in the full-screen player.
 * The iframe is created once into `hostRef` and never re-parented. Closing stops playback:
 * YouTube videos are never played hidden in the background.
 */
export function YouTubeStage() {
  const hostRef = useRef(null);
  const playback = useSelector((s) => s.playback);
  const fullscreen = useSelector((s) => s.player.fullscreen);
  const slot = useSyncExternalStore(videoSlot.subscribe, videoSlot.get, () => null);
  const inSlot = Boolean(fullscreen && slot);
  const rect = useSlotRect(inSlot ? slot : null);
  const visible = playback.playbackType === 'youtube_embed' && VISIBLE.has(playback.status);
  // The browser blocked autoplay (iPhone Safari and others): only a tap on YouTube's own player starts it.
  const needsTap = visible && playback.needsGesture;

  const setHost = useCallback((el) => {
    hostRef.current = el;
    if (el) registerYouTubeHost(el);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('sk-has-video', visible && !inSlot);
    return () => document.documentElement.classList.remove('sk-has-video');
  }, [visible, inSlot]);

  const style = inSlot && rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : undefined;

  return (
    <section className={`sk-yt-stage ${inSlot ? 'is-in-slot' : ''} ${needsTap ? 'needs-tap' : ''}`} hidden={!visible} style={style} aria-label="Official YouTube video" data-testid="youtube-stage">
      {!inSlot && (
        <header className="sk-yt-stage__head">
          <span className="sk-source-badge sk-source-badge--youtube_embed">
            <MonitorPlay size={12} aria-hidden="true" /> Plays with ads (YouTube) · official player
          </span>
          <button type="button" className="sk-yt-stage__close" onClick={stopPlayback} aria-label="Stop and close the YouTube player">
            <X size={16} aria-hidden="true" />
          </button>
        </header>
      )}
      {needsTap && (
        <p className="sk-yt-stage__tap" role="status">
          Tap ▶ on the video once to start. Your browser needs one tap on YouTube&apos;s player; after that, songs start on their own.
        </p>
      )}
      <div className="sk-yt-stage__frame" ref={setHost} />
      {!inSlot && touchDevice() && (
        <p className="sk-yt-stage__note">YouTube may stop when the screen turns off or you switch apps. Ad-free songs keep playing.</p>
      )}
    </section>
  );
}
