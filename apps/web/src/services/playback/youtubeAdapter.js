/**
 * YouTube adapter: the OFFICIAL YouTube IFrame Player API, nothing else.
 * - The player lives in a visible stage (≥ 200×200 px) rendered by <YouTubeStage>.
 * - Uses the privacy-enhanced youtube-nocookie.com host.
 * - YouTube's own controls, branding and ads stay intact; SK only calls the documented
 *   player methods (load/cue, play, pause, seek, volume).
 * - Audio is never extracted and the video is never hidden while playing.
 */
const API_SRC = 'https://www.youtube.com/iframe_api';
const PLAYER_HOST = 'https://www.youtube-nocookie.com';
// Browsers that block autoplay (iPhone Safari and others need one tap on the video itself) leave
// YouTube's player unstarted, sometimes after a short "buffering". It is watched until it plays:
// unstarted or cued after 3 s, or still buffering after 8 s, probably means it is waiting for that
// tap. A slow network looks the same, so this only shows a hint and never pauses the video.
const BLOCKED_AFTER_MS = 3000;
const STUCK_BUFFERING_MS = 8000;
const WATCH_FOR_MS = 20_000;

let apiPromise = null;
/** Loads the IFrame Player API script once. */
export function loadYouTubeIframeApi({ timeoutMs = 15_000 } = {}) {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const timer = setTimeout(() => {
      apiPromise = null;
      reject(new Error('youtube_unreachable'));
    }, timeoutMs);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      previous?.();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      clearTimeout(timer);
      apiPromise = null;
      script.remove();
      reject(new Error('youtube_unreachable'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

/** Documented IFrame Player parameters: inline on phones, no fullscreen, no related videos from other channels. */
export const PLAYER_VARS = () => ({ playsinline: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, enablejsapi: 1, origin: window.location.origin });

/**
 * Keeps the official iframe inline: no fullscreen permission (fs=0 already hides the button) and
 * webkit-playsinline for older iOS. Its src, size and YouTube's own UI are left untouched.
 */
function keepInline(host) {
  const iframe = host?.querySelector('iframe');
  if (!iframe) return;
  iframe.removeAttribute('allowfullscreen');
  iframe.setAttribute('webkit-playsinline', '');
  iframe.setAttribute('playsinline', '');
  const allow = (iframe.getAttribute('allow') ?? '').split(';').map((s) => s.trim()).filter((s) => s && !/^fullscreen/.test(s));
  iframe.setAttribute('allow', allow.join('; '));
  iframe.setAttribute('title', 'YouTube video player');
}

const ERROR_REASONS = { 2: 'unavailable', 5: 'media_error', 100: 'not_found', 101: 'not_embeddable', 150: 'not_embeddable', 153: 'not_embeddable' };

export function createYouTubeAdapter({ getHost, loadApi = loadYouTubeIframeApi } = {}) {
  let player = null;
  let playerReady = null;
  let current = null;
  let wantPlaying = false;
  let blockedTimer = null;
  let emit = () => {};
  let volumeState = { volume: 0.8, muted: false };

  const fire = (type, extra) => {
    if (current) emit({ type, ...extra });
  };
  const clearBlocked = () => {
    clearInterval(blockedTimer);
    blockedTimer = null;
  };
  function watchForBlockedStart(sourceId) {
    clearBlocked();
    const started = Date.now();
    blockedTimer = setInterval(() => {
      const elapsed = Date.now() - started;
      if (current !== sourceId || !wantPlaying || elapsed > WATCH_FOR_MS) return clearBlocked();
      if (elapsed < BLOCKED_AFTER_MS) return undefined;
      const S = window.YT.PlayerState;
      const state = player.getPlayerState?.();
      if ([S.UNSTARTED, S.CUED].includes(state) || (state === S.BUFFERING && elapsed >= STUCK_BUFFERING_MS)) {
        clearBlocked();
        fire('needs_tap');
      }
      return undefined;
    }, 500);
  }

  function onStateChange({ data }) {
    // YouTube's own state code, exposed for diagnostics and end-to-end checks.
    getHost()?.setAttribute('data-yt-state', String(data));
    const S = window.YT.PlayerState;
    if (data === S.PLAYING) {
      clearBlocked();
      fire('duration', { duration: player.getDuration?.() || 0 });
      fire('playing');
    } else if (data === S.PAUSED) fire('paused');
    else if (data === S.BUFFERING) fire('buffering');
    else if (data === S.ENDED) fire('ended');
    else if (data === S.CUED) fire('ready');
  }

  async function ensurePlayer() {
    if (playerReady) return playerReady;
    playerReady = (async () => {
      const YT = await loadApi();
      const host = getHost();
      if (!host) throw new Error('youtube_unreachable');
      const target = document.createElement('div');
      host.replaceChildren(target);
      await new Promise((resolve) => {
        player = new YT.Player(target, {
          host: PLAYER_HOST,
          width: '100%',
          height: '100%',
          // playsinline: iOS Safari plays in the page instead of taking over the screen.
          // fs: 0 hides YouTube's fullscreen button, so no phone enters fullscreen by itself.
          playerVars: PLAYER_VARS(),
          events: {
            onReady: (e) => {
              keepInline(host);
              resolve(e);
            },
            onStateChange,
            onError: ({ data }) => fire('error', { reason: ERROR_REASONS[data] ?? 'unavailable' }),
          },
        });
      });
      return player;
    })().catch((err) => {
      playerReady = null;
      throw err;
    });
    return playerReady;
  }

  return {
    kind: 'youtube_embed',
    onEvent(handler) {
      emit = handler;
    },
    async load(source, { autoplay }) {
      const id = source.providerTrackId;
      current = source.id;
      wantPlaying = autoplay;
      fire('loading');
      try {
        await ensurePlayer();
      } catch {
        fire('error', { reason: 'youtube_unreachable' });
        return;
      }
      if (current !== source.id) return; // superseded while the API loaded
      player.setVolume(Math.round(volumeState.volume * 100));
      if (volumeState.muted) player.mute();
      else player.unMute();
      if (wantPlaying) {
        player.loadVideoById({ videoId: id });
        watchForBlockedStart(source.id);
      } else {
        player.cueVideoById({ videoId: id });
      }
    },
    play() {
      wantPlaying = true;
      if (player && current) player.playVideo();
    },
    pause() {
      wantPlaying = false;
      clearBlocked();
      if (player && current) player.pauseVideo();
    },
    stop() {
      current = null;
      wantPlaying = false;
      clearBlocked();
      try {
        player?.stopVideo();
      } catch {
        // player may not be ready yet
      }
    },
    seek(seconds) {
      if (player && current && Number.isFinite(seconds)) player.seekTo(Math.max(0, seconds), true);
    },
    setVolume(volume, muted) {
      volumeState = { volume, muted };
      if (!player?.setVolume) return;
      player.setVolume(Math.round(Math.min(1, Math.max(0, volume)) * 100));
      if (muted) player.mute();
      else player.unMute();
    },
    getPosition: () => (player && current ? player.getCurrentTime?.() || 0 : 0),
    getDuration: () => (player && current ? player.getDuration?.() || 0 : 0),
    isActive: () => Boolean(current),
  };
}
