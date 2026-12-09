import { playerActions, selectCurrentTrackId } from '../../features/player/playerSlice.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { playbackActions, UNAVAILABLE_MESSAGES } from '../../features/playback/playbackSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';

const TICK_MS = 250;
// Moving on before this many seconds counts as a skip: SK then suggests fewer songs like it.
const SKIP_WITHIN_S = 30;
// Phone browsers pause YouTube when the page is hidden (screen locked, another app or tab).
// A pause that arrives while hidden, or in the instant after coming back (a frozen page delivers
// its events then, faster than anyone can tap pause), is resumed on return.
const RETURN_GRACE_MS = 800;
// Songs that cannot play are stepped over, but never more than this many in a row: a dead network
// must not race through the whole queue.
const MAX_AUTO_SKIPS = 3;
// Reasons that are the listener's own choice: never skipped over, never toasted.
const NO_SKIP = new Set(['youtube_disabled']);

/**
 * The single playback controller.
 *
 * Redux holds intent (queue, play/pause, volume). The controller turns intent into sound
 * through exactly one active adapter at a time:
 *   youtube_embed → official YouTube IFrame player
 *   direct_audio  → one HTMLAudioElement
 * Starting a track always stops the previous adapter first, and every async step carries a
 * generation number so a slow lookup can never start audio over a newer choice.
 *
 * When no authorised source exists, the player never substitutes other audio. If YouTube refuses
 * an embed (101/150) the next ranked upload is tried; when nothing is left the song is skipped
 * (with a small toast) if another song is queued, otherwise the player shows a calm
 * "can't be played right now" state with "Try another version" and "Skip".
 *
 * When the queue reaches its last song, `suggestNext` (if given) adds songs SK picked, so music
 * keeps going until the listener stops it. YouTube is never played while the page is hidden;
 * if the browser paused it there, it continues when the listener comes back.
 */
export function createPlaybackController({
  store,
  adapters,
  resolve,
  markFailed = () => {},
  catalogue,
  media = null,
  suggestNext = null,
  doc = typeof document === 'undefined' ? null : document,
  schedule = (fn) => queueMicrotask(fn),
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
  setTimeoutFn = setTimeout,
  now = () => Date.now(),
}) {
  let generation = 0;
  let active = null; // { adapter, source, gen }
  let lastToken = -1;
  let lastPlaying = false;
  let lastAllowYouTube = true;
  let autoAdvance = false;
  let failedSkips = 0; // songs stepped over in a row because they could not play
  let recorded = false;
  let lastIndex = -1;
  const skipped = []; // this session only
  let hiddenWhilePlaying = false;
  let visibleAt = 0;
  let backgroundPaused = null; // source id paused by the browser while the page was hidden
  let position = 0;
  let duration = 0;
  let ticker = null;
  const listeners = new Set();

  const emitClock = () => listeners.forEach((fn) => fn());
  const dispatchLater = (action) => schedule(() => store.dispatch(action));
  const setStatus = (patch) => dispatchLater(playbackActions.setPlayback(patch));

  let lastReportedDuration = 0;
  function reportPosition(p = position) {
    lastReportedDuration = duration;
    if (active?.source.playbackType === 'direct_audio') media?.setPosition?.(p, duration);
  }

  function startTicker() {
    if (ticker) return;
    ticker = setIntervalFn(() => {
      if (!active) return;
      const p = active.adapter.getPosition();
      const d = active.adapter.getDuration();
      let changed = false;
      if (d > 0 && d !== duration) {
        duration = d;
        changed = true;
      }
      if (p !== position) {
        // Lock-screen progress every few seconds (and whenever the length becomes known).
        if (Math.floor(p / 5) !== Math.floor(position / 5) || duration !== lastReportedDuration) reportPosition(p);
        position = p;
        changed = true;
      }
      if (changed) emitClock();
    }, TICK_MS);
  }
  function stopTicker() {
    clearIntervalFn(ticker);
    ticker = null;
  }

  function stopActive() {
    if (!active) return;
    active.adapter.stop();
    active = null;
    stopTicker();
  }

  function markUnavailable(trackId, reason) {
    stopActive();
    const message = UNAVAILABLE_MESSAGES[reason] ?? UNAVAILABLE_MESSAGES.unavailable;
    setStatus({ status: 'unavailable', trackId, sourceId: null, provider: null, playbackType: null, reason, message, why: null, needsGesture: false });
    media?.setState('none');
    const { player } = store.getState();
    const { queue, index } = player;
    // Step over a song that cannot be played when another one is queued, with a quiet toast.
    // Only while the listener wants music, a few songs in a row at most, and never a song they
    // went back to or picked in the queue.
    if (!NO_SKIP.has(reason) && !player.picked && player.isPlaying && index < queue.length - 1 && failedSkips < MAX_AUTO_SKIPS) {
      failedSkips += 1;
      autoAdvance = true;
      const title = catalogue.getTrack(trackId)?.title;
      dispatchLater(showToast(title ? `Couldn’t play “${title}”. Playing the next song.` : 'Couldn’t play that song. Playing the next one.'));
      dispatchLater(playerActions.next({ auto: true }));
      return;
    }
    autoAdvance = false;
    failedSkips = 0;
    dispatchLater(playerActions.pause());
  }

  let lastVolumeKey = null;
  function applyVolume(force = false) {
    const { volume, muted } = store.getState().player;
    const key = `${active?.source.id}|${volume}|${muted}`;
    if (!active || (!force && key === lastVolumeKey)) return;
    lastVolumeKey = key;
    active.adapter.setVolume(volume, muted);
  }

  /** At the last song, add songs SK picked so the music keeps going. Returns how many were added. */
  function topUpQueue() {
    if (!suggestNext) return 0;
    const { settings, player } = store.getState();
    if (settings.autoplay === false || settings.smartContinue === false || player.repeat !== 'off') return 0;
    if (player.index < 0 || player.index < player.queue.length - 1) return 0;
    let ids;
    try {
      ids = suggestNext({ queue: player.queue, index: player.index, skippedIds: [...skipped] }) ?? [];
    } catch {
      ids = []; // a suggestion problem must never stop the current song
    }
    if (ids.length) dispatchLater(playerActions.appendSuggestions(ids));
    return ids.length;
  }

  async function startTrack(trackId, { fresh = false } = {}) {
    const gen = ++generation;
    stopActive();
    backgroundPaused = null;
    recorded = false;
    position = 0;
    const track = trackId ? catalogue.getTrack(trackId) : null;
    duration = track?.durationSec ?? 0;
    emitClock();
    if (!track) {
      setStatus({ status: 'idle', trackId: null, sourceId: null, provider: null, playbackType: null, reason: null, message: null, why: null, needsGesture: false });
      media?.setState('none');
      return;
    }
    media?.setMetadata(track);
    setStatus({ status: 'resolving', trackId, sourceId: null, provider: null, playbackType: null, reason: null, message: null, why: null, needsGesture: false });
    topUpQueue();

    let result;
    try {
      result = await resolve(trackId, { fresh });
    } catch {
      result = { status: 'unavailable', reason: 'network_error' };
    }
    if (gen !== generation) return; // a newer choice replaced this one

    if (result.status !== 'resolved') {
      markUnavailable(trackId, result.reason);
      return;
    }
    const { source } = result;
    const adapter = adapters[source.playbackType];
    if (!adapter) {
      markUnavailable(trackId, 'unavailable');
      return;
    }
    active = { adapter, source, gen, tried: [source.id], alternates: [...(result.alternates ?? [])].filter((a) => a && a.id !== source.id && adapters[a.playbackType]) };
    if (source.duration > 0) duration = source.duration;
    setStatus({ status: 'loading', trackId, sourceId: source.id, provider: source.provider, playbackType: source.playbackType, reason: null, message: null, why: result.why ?? null, needsGesture: false });
    media?.setMetadata(track, source);
    applyVolume(true);
    adapter.load(source, { autoplay: store.getState().player.isPlaying });
  }

  function onAdapterEvent(adapter, event) {
    if (!active || active.adapter !== adapter) return; // events from a stopped adapter
    const { trackId } = store.getState().playback;
    const state = store.getState();
    switch (event.type) {
      case 'loading':
        setStatus({ status: 'loading' });
        break;
      case 'ready':
        setStatus({ status: state.player.isPlaying ? 'loading' : 'paused' });
        break;
      case 'buffering':
        setStatus({ status: 'buffering' });
        break;
      case 'duration':
        if (event.duration > 0) {
          duration = event.duration;
          emitClock();
        }
        break;
      case 'playing':
        autoAdvance = false;
        failedSkips = 0;
        setStatus({ status: 'playing', needsGesture: false });
        media?.setState('playing');
        startTicker();
        // The listener may have used YouTube's own controls: mirror that intent.
        if (!state.player.isPlaying) dispatchLater(playerActions.play());
        if (!recorded && state.settings.rememberHistory) {
          recorded = true;
          dispatchLater(libraryActions.recordPlay(selectCurrentTrackId(state)));
        }
        break;
      case 'paused':
        if (hiddenWhilePlaying && state.player.isPlaying && (doc?.visibilityState === 'hidden' || now() - visibleAt < RETURN_GRACE_MS)) backgroundPaused = active.source.id;
        setStatus({ status: 'paused' });
        media?.setState('paused');
        if (state.player.isPlaying) dispatchLater(playerActions.pause());
        break;
      case 'needs_tap':
        // YouTube has not started yet, perhaps waiting for a tap on its own player: say so and keep
        // waiting (it may simply be slow). Its 'playing' event clears the hint.
        setStatus({ needsGesture: true });
        break;
      case 'blocked':
        setStatus({ status: 'paused', needsGesture: true });
        if (state.player.isPlaying) dispatchLater(playerActions.pause());
        break;
      case 'ended':
        handleEnded();
        break;
      case 'error': {
        // YouTube refused this embed (101/150), or the file failed: try the next ranked alternate
        // before giving up. Only when every alternate fails is the song "unavailable". Failed
        // sources are remembered, so a later lookup ("Try another version") skips them.
        const id = trackId ?? selectCurrentTrackId(state);
        if (tryAlternate(id)) break;
        if (event.reason !== 'youtube_unreachable') markFailed(id, active.tried ?? [active.source.id]);
        markUnavailable(id, event.reason ?? 'unavailable');
        break;
      }
      default:
        break;
    }
  }

  function tryAlternate(trackId) {
    const next = active?.alternates?.shift();
    if (!next || !trackId) return false;
    const adapter = adapters[next.playbackType];
    active.adapter.stop?.();
    active = { adapter, source: next, gen: active.gen, tried: [...(active.tried ?? []), next.id], alternates: active.alternates };
    setStatus({ status: 'loading', trackId, sourceId: next.id, provider: next.provider, playbackType: next.playbackType, reason: null, message: null, why: 'next best upload (the first could not be embedded)', needsGesture: false });
    media?.setMetadata(catalogue.getTrack(trackId), next);
    applyVolume(true);
    adapter.load(next, { autoplay: store.getState().player.isPlaying });
    return true;
  }

  function handleEnded() {
    const { repeat, queue, index } = store.getState().player;
    if (repeat === 'one' && active) {
      active.adapter.seek(0);
      active.adapter.play();
      return;
    }
    // "Play the next song automatically" off: stop at the end of each song.
    const autoplay = store.getState().settings?.autoplay !== false;
    const atEnd = index >= queue.length - 1 && repeat !== 'all';
    if (autoplay && atEnd && topUpQueue() > 0) {
      autoAdvance = true;
      dispatchLater(playerActions.next({ auto: true }));
      return;
    }
    if (!autoplay || atEnd) {
      setStatus({ status: 'ended' });
      position = duration;
      emitClock();
      dispatchLater(playerActions.pause());
      return;
    }
    autoAdvance = true;
    dispatchLater(playerActions.next({ auto: true }));
  }

  /** The listener moved on early from a song that was playing: a hint for what to suggest. */
  function noteSkip(state) {
    const prevId = active ? store.getState().playback.trackId : null;
    const nextId = selectCurrentTrackId(state);
    if (!prevId || prevId === nextId || autoAdvance || position >= SKIP_WITHIN_S || state.player.index <= lastIndex) return;
    skipped.push(prevId);
    if (skipped.length > 50) skipped.shift();
  }

  function onVisibility() {
    if (doc.visibilityState === 'hidden') {
      hiddenWhilePlaying = Boolean(store.getState().player.isPlaying && active);
      return;
    }
    visibleAt = now();
    for (const ms of [300, RETURN_GRACE_MS + 100]) setTimeoutFn(resumeAfterBackground, ms);
  }

  function resumeAfterBackground() {
    if (doc?.visibilityState !== 'visible' || !backgroundPaused || active?.source.id !== backgroundPaused) return;
    backgroundPaused = null;
    hiddenWhilePlaying = false;
    if (!store.getState().player.isPlaying) store.dispatch(playerActions.play());
  }

  function onStoreChange() {
    const state = store.getState();
    const { playToken, isPlaying } = state.player;
    if (playToken !== lastToken) {
      noteSkip(state);
      lastToken = playToken;
      lastPlaying = isPlaying;
      lastIndex = state.player.index;
      startTrack(selectCurrentTrackId(state));
    } else if (isPlaying !== lastPlaying) {
      lastPlaying = isPlaying;
      if (active) {
        // Called synchronously inside the click that changed intent, so browsers allow sound.
        if (isPlaying) active.adapter.play();
        else active.adapter.pause();
        if (!isPlaying) stopTicker();
      } else if (isPlaying) {
        // Play pressed on an unavailable or idle track: try resolving again (e.g. network back).
        startTrack(selectCurrentTrackId(state));
      }
    }
    if (state.settings.allowYouTube !== lastAllowYouTube) {
      lastAllowYouTube = state.settings.allowYouTube;
      if (!lastAllowYouTube && active?.source.playbackType === 'youtube_embed') markUnavailable(selectCurrentTrackId(state), 'youtube_disabled');
    }
    applyVolume();
  }

  for (const adapter of Object.values(adapters)) adapter.onEvent((event) => onAdapterEvent(adapter, event));

  return {
    init() {
      const state = store.getState();
      lastToken = state.player.playToken;
      lastPlaying = state.player.isPlaying;
      lastAllowYouTube = state.settings.allowYouTube;
      lastIndex = state.player.index;
      duration = catalogue.getTrack(selectCurrentTrackId(state))?.durationSec ?? 0;
      const unsubscribe = store.subscribe(onStoreChange);
      doc?.addEventListener('visibilitychange', onVisibility);
      return () => {
        unsubscribe();
        doc?.removeEventListener('visibilitychange', onVisibility);
      };
    },
    seek(seconds) {
      const target = Math.min(Math.max(0, seconds), duration || seconds);
      position = target;
      active?.adapter.seek(target);
      reportPosition(target);
      emitClock();
    },
    /** "Previous" restarts the song after 3 seconds, like a physical player. */
    previousOrRestart() {
      if (position > 3 && active) this.seek(0);
      else store.dispatch(playerActions.previous());
    },
    /** Stops playback entirely (used by the YouTube stage's close button). */
    stop() {
      stopActive();
      // "stopped" hides the YouTube stage; pressing play again loads the same source afresh.
      setStatus({ status: 'stopped', needsGesture: false });
      dispatchLater(playerActions.pause());
    },
    /** fresh: the listener pressed "Try another version": look again, skipping sources that failed. */
    retry({ fresh = false } = {}) {
      failedSkips = MAX_AUTO_SKIPS; // the listener is watching this song: no skipping past it
      if (!store.getState().player.isPlaying) {
        lastPlaying = true; // this call starts the song itself
        store.dispatch(playerActions.play());
      }
      startTrack(selectCurrentTrackId(store.getState()), { fresh });
    },
    getPosition: () => position,
    getDuration: () => duration,
    activeSource: () => active?.source ?? null,
    clock: {
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      getPosition: () => position,
      getDuration: () => duration,
    },
  };
}
