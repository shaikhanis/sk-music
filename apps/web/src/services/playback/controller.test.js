import { beforeEach, describe, expect, it } from 'vitest';
import { normalizeJamendoTrack, normalizeYouTubeVideo } from '@sk/music-engine';
import { createAppStore } from '../../app/store.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { catalogue } from '../engine.js';
import { createPlaybackController } from './controller.js';

// Provider-shaped track records for the controller logic only. The adapters below are mocks:
// nothing is fetched and no audio is played in unit tests. Real playback is tested end to end.
const ytTrack = normalizeYouTubeVideo({
  id: 'Ctl00000001',
  snippet: { title: 'Controller Test Song', channelTitle: 'Test Artist - Topic', channelId: 'UC1', thumbnails: {} },
  contentDetails: { duration: 'PT3M0S' },
  status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
});
const jmTrack = normalizeJamendoTrack({
  id: '9000001',
  name: 'Controller Test Licensed',
  duration: 200,
  artist_id: '1',
  artist_name: 'CC Artist',
  audio: 'https://prod-1.storage.jamendo.com/?trackid=9000001&format=mp32',
  license_ccurl: 'http://creativecommons.org/licenses/by/3.0/',
  shareurl: 'https://www.jamendo.com/track/9000001',
});
catalogue.registerExternalTracks([ytTrack, jmTrack]);
const CATALOGUE_SONG = 'lag-ja-gale'; // metadata only: resolved through the resolver

function mockAdapter(kind) {
  let emit = () => {};
  const calls = [];
  return {
    kind,
    calls,
    names: () => calls.map((c) => c[0]),
    emit: (event) => emit(event),
    onEvent: (h) => {
      emit = h;
    },
    load: (source, { autoplay }) => calls.push(['load', source.id, autoplay]),
    play: () => calls.push(['play']),
    pause: () => calls.push(['pause']),
    stop: () => calls.push(['stop']),
    seek: (t) => calls.push(['seek', t]),
    setVolume: () => {},
    getPosition: () => 0,
    getDuration: () => 0,
    isActive: () => true,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(resolutions = {}, extra = {}) {
  const store = createAppStore({ persist: false });
  const yt = mockAdapter('youtube_embed');
  const audio = mockAdapter('direct_audio');
  const pending = new Map();
  const resolve = (id) => {
    const r = resolutions[id];
    if (r === 'defer') return new Promise((done) => pending.set(id, done));
    if (r) return Promise.resolve(r);
    const t = catalogue.getTrack(id);
    return Promise.resolve(t.playbackType === 'none' ? { status: 'unavailable', reason: 'no_authorized_match' } : { status: 'resolved', source: t, why: null });
  };
  const controller = createPlaybackController({ store, adapters: { youtube_embed: yt, direct_audio: audio }, resolve, catalogue, setIntervalFn: () => 0, clearIntervalFn: () => {}, doc: null, ...extra });
  controller.init();
  return { store, yt, audio, controller, pending };
}

describe('playback controller', () => {
  let ctx;
  beforeEach(() => {
    ctx = setup();
  });

  it('plays a YouTube source in the official embed adapter only', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    expect(ctx.yt.calls).toContainEqual(['load', ytTrack.id, true]);
    expect(ctx.audio.calls.filter((c) => c[0] === 'load')).toEqual([]);
    expect(ctx.store.getState().playback).toMatchObject({ status: 'loading', provider: 'youtube', playbackType: 'youtube_embed' });
    ctx.yt.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().playback.status).toBe('playing');
  });

  it('a YouTube video waiting for a tap gets a hint but is not paused', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'needs_tap' });
    await flush();
    expect(ctx.store.getState().playback).toMatchObject({ status: 'loading', needsGesture: true });
    expect(ctx.store.getState().player.isPlaying).toBe(true);
    expect(ctx.yt.names()).not.toContain('pause');
    ctx.yt.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().playback).toMatchObject({ status: 'playing', needsGesture: false });
  });

  it('plays licensed audio in the direct audio adapter', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [jmTrack.id] }));
    await flush();
    expect(ctx.audio.calls).toContainEqual(['load', jmTrack.id, true]);
    expect(ctx.store.getState().playback.playbackType).toBe('direct_audio');
  });

  it('stops the previous provider before starting the next, and ignores its late events', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, jmTrack.id] }));
    await flush();
    ctx.store.dispatch(playerActions.next());
    await flush();
    expect(ctx.yt.names()).toEqual(['load', 'stop']);
    expect(ctx.audio.names()).toEqual(['load']);
    // A late "playing" from the stopped YouTube player must not change anything.
    ctx.yt.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().playback.playbackType).toBe('direct_audio');
    expect(ctx.store.getState().playback.status).toBe('loading');
  });

  it('shows "unavailable" and stays silent when no authorised recording exists', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG] }));
    await flush();
    await flush();
    const { playback, player } = ctx.store.getState();
    expect(playback).toMatchObject({ status: 'unavailable', reason: 'no_authorized_match' });
    expect(playback.message).toMatch(/couldn’t find a full version/i);
    expect(player.isPlaying).toBe(false);
    expect(ctx.yt.names()).not.toContain('load');
    expect(ctx.audio.names()).not.toContain('load');
  });

  it('"Try again" asks the resolver for a fresh look; an ordinary play does not', async () => {
    const seen = [];
    const resolve = (id, opts) => {
      seen.push([id, opts]);
      return Promise.resolve({ status: 'unavailable', reason: 'no_authorized_match' });
    };
    const { store, controller } = setup({}, { resolve });
    store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG] }));
    await flush();
    controller.retry({ fresh: true });
    await flush();
    expect(seen).toEqual([
      [CATALOGUE_SONG, { fresh: false }],
      [CATALOGUE_SONG, { fresh: true }],
    ]);
  });

  it('never lets a slow lookup start audio over a newer choice', async () => {
    ctx = setup({ [CATALOGUE_SONG]: 'defer' });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG, jmTrack.id] }));
    await flush();
    ctx.store.dispatch(playerActions.next());
    await flush();
    ctx.pending.get(CATALOGUE_SONG)({ status: 'resolved', source: ytTrack, why: 'test' });
    await flush();
    expect(ctx.yt.names()).not.toContain('load');
    expect(ctx.audio.calls).toContainEqual(['load', jmTrack.id, true]);
  });

  it('advances through the queue when a song ends and repeats one song when asked', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, jmTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'ended' });
    await flush();
    expect(ctx.store.getState().player.index).toBe(1);
    expect(ctx.audio.names()).toContain('load');

    ctx.store.dispatch(playerActions.setRepeat('one'));
    ctx.audio.emit({ type: 'ended' });
    await flush();
    expect(ctx.store.getState().player.index).toBe(1);
    expect(ctx.audio.calls.slice(-2)).toEqual([['seek', 0], ['play']]);
  });

  it('stops at the end of a song when "play the next song automatically" is off', async () => {
    ctx.store.dispatch(settingsActions.updateSettings({ autoplay: false }));
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, jmTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'ended' });
    await flush();
    expect(ctx.store.getState().player.index).toBe(0);
    expect(ctx.store.getState().player.isPlaying).toBe(false);
    expect(ctx.store.getState().playback.status).toBe('ended');
    expect(ctx.audio.names()).not.toContain('load');
  });

  it('previous goes back a song; next/previous only ever keep one source active', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, jmTrack.id], startIndex: 1 }));
    await flush();
    ctx.controller.previousOrRestart();
    await flush();
    expect(ctx.store.getState().player.index).toBe(0);
    expect(ctx.audio.names()).toEqual(['load', 'stop']);
    expect(ctx.yt.names()).toEqual(['load']);
  });

  it('skips unplayable songs during continuous play only', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, CATALOGUE_SONG, jmTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'ended' });
    for (let i = 0; i < 4; i += 1) await flush();
    expect(ctx.store.getState().player.index).toBe(2);
    expect(ctx.audio.calls).toContainEqual(['load', jmTrack.id, true]);
  });

  it('pause and play from the UI reach the active adapter; YouTube controls sync back', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'playing' });
    await flush();
    ctx.store.dispatch(playerActions.togglePlay());
    expect(ctx.yt.calls.at(-1)).toEqual(['pause']);
    // Listener presses play inside the YouTube player itself.
    ctx.yt.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().player.isPlaying).toBe(true);
  });

  it('records history only after real playback starts, and only with consent', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [jmTrack.id] }));
    await flush();
    expect(ctx.store.getState().library.history.some((h) => h.trackId === jmTrack.id)).toBe(false);
    ctx.audio.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().library.history[0].trackId).toBe(jmTrack.id);

    ctx = setup();
    ctx.store.dispatch(settingsActions.updateSettings({ rememberHistory: false }));
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [jmTrack.id] }));
    await flush();
    ctx.audio.emit({ type: 'playing' });
    await flush();
    expect(ctx.store.getState().library.history.some((h) => h.trackId === jmTrack.id)).toBe(false);
  });

  it('stops the YouTube player when the listener turns it off', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.store.dispatch(settingsActions.updateSettings({ allowYouTube: false }));
    await flush();
    expect(ctx.yt.names()).toContain('stop');
    expect(ctx.store.getState().playback).toMatchObject({ status: 'unavailable', reason: 'youtube_disabled' });
  });

  it('a media error marks the track unavailable instead of playing something else', async () => {
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'error', reason: 'not_embeddable' });
    await flush();
    expect(ctx.store.getState().playback).toMatchObject({ status: 'unavailable', reason: 'not_embeddable' });
    expect(ctx.audio.names()).toEqual([]);
  });
});

describe('closing the YouTube player', () => {
  it('stops the embed, hides it and can start again from play', async () => {
    const ctx = setup();
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'playing' });
    await flush();
    ctx.controller.stop();
    await flush();
    expect(ctx.yt.calls.at(-1)).toEqual(['stop']);
    expect(ctx.store.getState().playback.status).toBe('stopped');
    expect(ctx.store.getState().player.isPlaying).toBe(false);
    ctx.store.dispatch(playerActions.play());
    await flush();
    expect(ctx.yt.calls.filter((c) => c[0] === 'load')).toHaveLength(2);
  });
});

describe('keeps the music going', () => {
  it('at the last song, adds songs SK picked, then plays on into them', async () => {
    const asks = [];
    const suggestNext = (input) => {
      asks.push(input);
      return input.queue.includes(jmTrack.id) ? [] : [jmTrack.id];
    };
    const ctx = setup({}, { suggestNext });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    expect(ctx.store.getState().player.queue).toEqual([ytTrack.id, jmTrack.id]);
    expect(ctx.store.getState().player.suggestedIds).toEqual([jmTrack.id]);
    ctx.yt.emit({ type: 'playing' });
    ctx.yt.emit({ type: 'ended' });
    await flush();
    await flush();
    expect(ctx.audio.calls).toContainEqual(['load', jmTrack.id, true]);
    expect(asks[0]).toMatchObject({ queue: [ytTrack.id], index: 0, skippedIds: [] });
  });

  it('adds nothing when "keep playing" or autoplay is off, or the queue repeats', async () => {
    for (const patch of [{ smartContinue: false }, { autoplay: false }]) {
      let asked = 0;
      const ctx = setup({}, { suggestNext: () => (asked += 1) && [jmTrack.id] });
      ctx.store.dispatch(settingsActions.updateSettings(patch));
      ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
      await flush();
      expect(asked).toBe(0);
      expect(ctx.store.getState().player.queue).toEqual([ytTrack.id]);
    }
    let asked = 0;
    const ctx = setup({}, { suggestNext: () => (asked += 1) && [jmTrack.id] });
    ctx.store.dispatch(playerActions.setRepeat('all'));
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    expect(asked).toBe(0);
  });

  it('remembers a song skipped in its first seconds, for the next picks', async () => {
    const asks = [];
    const ctx = setup({}, { suggestNext: (input) => asks.push(input) && [] });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id, jmTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'playing' });
    ctx.store.dispatch(playerActions.next());
    await flush();
    expect(asks.at(-1).skippedIds).toEqual([ytTrack.id]);
  });
});

describe('screen off or another app (phones)', () => {
  function fakeDocument() {
    const handlers = new Set();
    return {
      visibilityState: 'visible',
      addEventListener: (type, fn) => handlers.add(fn),
      removeEventListener: (type, fn) => handlers.delete(fn),
      set(state) {
        this.visibilityState = state;
        handlers.forEach((fn) => fn());
      },
    };
  }

  it('YouTube paused by the browser while hidden continues when the listener comes back', async () => {
    const doc = fakeDocument();
    const timers = [];
    const ctx = setup({}, { doc, setTimeoutFn: (fn) => timers.push(fn) });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'playing' });
    await flush();
    doc.set('hidden');
    ctx.yt.emit({ type: 'paused' }); // the phone browser paused the video
    await flush();
    expect(ctx.store.getState().player.isPlaying).toBe(false);
    timers.forEach((fn) => fn()); // nothing happens while still hidden
    expect(ctx.store.getState().player.isPlaying).toBe(false);
    doc.set('visible');
    timers.splice(0).forEach((fn) => fn());
    await flush();
    expect(ctx.store.getState().player.isPlaying).toBe(true);
    expect(ctx.yt.names().at(-1)).toBe('play');
  });

  it('a pause the listener chose stays paused', async () => {
    const doc = fakeDocument();
    const timers = [];
    const ctx = setup({}, { doc, setTimeoutFn: (fn) => timers.push(fn) });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [ytTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'playing' });
    ctx.store.dispatch(playerActions.pause());
    ctx.yt.emit({ type: 'paused' });
    await flush();
    doc.set('hidden');
    doc.set('visible');
    timers.splice(0).forEach((fn) => fn());
    await flush();
    expect(ctx.store.getState().player.isPlaying).toBe(false);
  });
});

describe('embed refused (YouTube onError 101/150)', () => {
  const alt = normalizeYouTubeVideo({
    id: 'Alt00000001',
    snippet: { title: 'Controller Test Song', channelTitle: 'Test Label', channelId: 'UC2', thumbnails: {} },
    contentDetails: { duration: 'PT3M0S' },
    status: { embeddable: true, privacyStatus: 'public', uploadStatus: 'processed' },
  });
  catalogue.registerExternalTracks([alt]);

  it('tries the next ranked alternate in the same page before giving up', async () => {
    const source = catalogue.getTrack(ytTrack.id);
    const ctx = setup({ [CATALOGUE_SONG]: { status: 'resolved', source, why: null, alternates: [catalogue.getTrack(alt.id)] } });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG] }));
    await flush();
    expect(ctx.yt.calls).toContainEqual(['load', ytTrack.id, true]);
    ctx.yt.emit({ type: 'error', reason: 'not_embeddable' });
    expect(ctx.yt.calls).toContainEqual(['load', alt.id, true]);
    await flush();
    expect(ctx.store.getState().playback).toMatchObject({ status: 'loading', sourceId: alt.id });
  });

  it('shows "unavailable" only when every alternate failed, and reports the failed uploads', async () => {
    const source = catalogue.getTrack(ytTrack.id);
    const failedReports = [];
    const ctx = setup({ [CATALOGUE_SONG]: { status: 'resolved', source, why: null, alternates: [catalogue.getTrack(alt.id)] } }, { markFailed: (id, ids) => failedReports.push([id, ids]) });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG] }));
    await flush();
    ctx.yt.emit({ type: 'error', reason: 'not_embeddable' });
    ctx.yt.emit({ type: 'error', reason: 'not_embeddable' });
    await flush();
    expect(ctx.store.getState().playback).toMatchObject({ status: 'unavailable', reason: 'not_embeddable' });
    expect(failedReports).toEqual([[CATALOGUE_SONG, [ytTrack.id, alt.id]]]);
  });

  it('a blocked video with no alternate left skips to the next song in the queue, with a quiet toast', async () => {
    const source = catalogue.getTrack(ytTrack.id);
    const ctx = setup({ [CATALOGUE_SONG]: { status: 'resolved', source, why: null, alternates: [] } });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG, jmTrack.id] }));
    await flush();
    ctx.yt.emit({ type: 'error', reason: 'not_embeddable' });
    await flush();
    await flush();
    const state = ctx.store.getState();
    expect(state.player.index).toBe(1);
    expect(state.player.isPlaying).toBe(true);
    expect(ctx.audio.calls).toContainEqual(['load', jmTrack.id, true]);
    expect(state.ui.toasts.at(-1).message).toMatch(/Couldn’t play “Lag Ja Gale”/);
  });

  it('never races through the queue: at most three songs in a row are skipped', async () => {
    const ids = catalogue.allTracks().filter((t) => t.playbackType === 'none').slice(0, 6).map((t) => t.id);
    const ctx = setup(Object.fromEntries(ids.map((id) => [id, { status: 'unavailable', reason: 'network_error' }])));
    ctx.store.dispatch(playerActions.playTracks({ trackIds: ids }));
    for (let i = 0; i < 8; i += 1) await flush();
    const { player, playback } = ctx.store.getState();
    expect(player.index).toBe(3);
    expect(player.isPlaying).toBe(false);
    expect(playback.status).toBe('unavailable');
  });

  it('a song the listener went back to is never skipped over, even if it cannot play', async () => {
    const ctx = setup({ [CATALOGUE_SONG]: { status: 'unavailable', reason: 'network_error' } });
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG, jmTrack.id], startIndex: 1 }));
    await flush();
    ctx.audio.emit({ type: 'playing' });
    await flush();
    ctx.store.dispatch(playerActions.previous());
    for (let i = 0; i < 4; i += 1) await flush();
    const { player, playback } = ctx.store.getState();
    expect(player.index).toBe(0);
    expect(playback.status).toBe('unavailable');
    expect(player.isPlaying).toBe(false);
  });

  it('the last song in the queue is not skipped: the listener sees "Try another version" and "Skip"', async () => {
    const ctx = setup();
    ctx.store.dispatch(playerActions.playTracks({ trackIds: [CATALOGUE_SONG] }));
    await flush();
    await flush();
    expect(ctx.store.getState().playback.status).toBe('unavailable');
    expect(ctx.store.getState().player.index).toBe(0);
  });
});
