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
// A video that has not even started buffering after this long was blocked by the browser's
// autoplay rules (iPhone Safari and others need one tap on the video itself).
const BLOCKED_AFTER_MS = 3000;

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
    clearTimeout(blockedTimer);
    blockedTimer = null;
  };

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
          playerVars: { playsinline: 1, rel: 0, enablejsapi: 1, origin: window.location.origin },
          events: {
            onReady: resolve,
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
        clearBlocked();
        // Browsers may block autoplay with sound (notably iOS); then ask for a tap.
        blockedTimer = setTimeout(() => {
          const state = player.getPlayerState?.();
          if (current === source.id && wantPlaying && [window.YT.PlayerState.UNSTARTED, window.YT.PlayerState.CUED].includes(state)) fire('blocked');
        }, BLOCKED_AFTER_MS);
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
