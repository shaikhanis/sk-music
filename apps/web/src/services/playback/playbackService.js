import { isPlayable } from '@sk/api-contracts';
import { officialVideoFor } from '@sk/music-engine/playback/officialVideos';
import { playerActions } from '../../features/player/playerSlice.js';
import { catalogue, engine } from '../engine.js';
import { streamsApi } from '../streams/streamsApi.js';
import { createPlaybackController } from './controller.js';
import { createSourceResolver } from './sourceResolver.js';
import { createAudioAdapter } from './audioAdapter.js';
import { createYouTubeAdapter } from './youtubeAdapter.js';
import { bindMediaActions, setMediaMetadata, setMediaPlaybackState, setMediaPosition } from './mediaSession.js';

/**
 * The one playback service for the whole app.
 *
 * Redux says *what* should play; the controller created here decides *how*:
 *   - catalogue songs are resolved to an authorised source (official YouTube upload or
 *     licensed direct audio), or reported "Playback unavailable";
 *   - youtube_embed sources play in the official, visible YouTube IFrame player;
 *   - direct_audio sources play in a single HTMLAudioElement.
 * It is created once, outside React, so route changes and re-renders never add players.
 */
let store = null;
let controller = null;
let resolver = null;
let youtubeHost = null;

/** The YouTube stage registers the element the official player is mounted into. */
export function registerYouTubeHost(el) {
  youtubeHost = el;
}

const emptyClock = { subscribe: () => () => {}, getPosition: () => 0, getDuration: () => 0 };
const clock = () => controller?.clock ?? emptyClock;

export function seek(seconds) {
  controller?.seek(seconds);
}
export const getPosition = () => controller?.getPosition() ?? 0;
export const getDuration = () => controller?.getDuration() ?? 0;

export const playbackClock = {
  subscribe: (fn) => clock().subscribe(fn),
  getSnapshot: () => clock().getPosition(),
  getDuration: () => clock().getDuration(),
};

/** "Previous" restarts the song after 3 seconds, like a physical player. */
export function previousOrRestart() {
  if (controller) controller.previousOrRestart();
  else store?.dispatch(playerActions.previous());
}

/** Stops the current source completely (e.g. closing the YouTube player). */
export const stopPlayback = () => controller?.stop();
export const retryPlayback = () => controller?.retry({ fresh: true });

/**
 * The listener answered "Play 30-second preview" for the current song: play Apple's labelled
 * preview of that recording now, and for the rest of this session.
 */
export function playPreviewInstead() {
  if (!store || !resolver) return;
  const state = store.getState();
  const trackId = state.player.queue[state.player.index];
  if (!trackId) return;
  resolver.acceptPreview(trackId);
  if (state.player.isPlaying) controller?.retry();
  else store.dispatch(playerActions.play());
}
export const getActiveSource = () => controller?.activeSource() ?? null;

/**
 * Finds any song by name on YouTube (SK's cached, quota-guarded server search) and plays it in
 * this page's official YouTube player. Used after the catalogue and Apple's catalogue had nothing.
 * @returns {Promise<{status: 'resolved', source: object} | {status: 'unavailable', reason: string}>}
 */
export async function playRequest(query, { label } = {}) {
  if (!store || !resolver) return { status: 'unavailable', reason: 'unavailable' };
  const result = await resolver.resolveQuery(query);
  if (result.status !== 'resolved') return result;
  store.dispatch(playerActions.playTracks({ trackIds: [result.source.id], startIndex: 0, context: { type: 'search', id: `yt:${result.source.providerTrackId}`, label: label ?? result.source.title } }));
  return result;
}

const media = {
  setMetadata(track, source = null) {
    const artwork = source?.artwork ?? track.artwork;
    setMediaMetadata({
      title: track.title,
      artist: track.artist || catalogue.names(track.artistIds).join(', '),
      album: track.album ?? catalogue.getAlbum(track.albumId)?.title ?? 'Single',
      artwork: artwork ? [{ src: artwork, sizes: '600x600', type: 'image/jpeg' }] : [],
    });
  },
  setState: setMediaPlaybackState,
  setPosition: setMediaPosition,
};

let youTubeSearchOn = false;
let providersAsked = false;

/** Songs SK can actually play right now: never suggest one that would only say "unavailable". */
function canPlay(track) {
  const { allowYouTube } = store.getState().settings;
  if (track.playbackType !== 'none') return isPlayable(track) && (track.playbackType !== 'youtube_embed' || allowYouTube);
  return allowYouTube && (Boolean(officialVideoFor(track.id)) || youTubeSearchOn);
}

/** What to add when the queue ends: from this listener's queue, likes and skips, on this device. */
function suggestNext({ queue, index, skippedIds }) {
  if (!providersAsked) {
    // Asked once, only when needed; until it answers, only songs with a verified upload are picked.
    providersAsked = true;
    streamsApi
      .providers()
      .then((p) => {
        youTubeSearchOn = Boolean(p?.youtube?.search);
      })
      .catch(() => {});
  }
  const { settings, library } = store.getState();
  const personal = settings.personalised !== false;
  const recentIds = queue.slice(Math.max(0, index - 4), index + 1);
  const recentlyPlayed = settings.rememberHistory ? library.history.slice(0, 25).map((h) => h.trackId) : [];
  const ask = (avoidIds) =>
    engine.recommend.continueListening({
      recentIds,
      likedIds: personal ? library.likedTrackIds : [],
      skippedIds: personal ? skippedIds : [],
      avoidIds,
      canPlay,
      limit: 10,
      seed: `${queue[index]}-${queue.length}`,
    });
  const ids = ask([...queue, ...recentlyPlayed]);
  // A long session can use up the small catalogue: then allow songs from earlier in the queue.
  return ids.length >= 3 ? ids : ask(queue.slice(-20));
}

export function initPlayback(appStore) {
  if (store) return;
  store = appStore;
  resolver = createSourceResolver({ api: streamsApi, catalogue, getState: store.getState, dispatch: store.dispatch });
  controller = createPlaybackController({
    store,
    catalogue,
    resolve: resolver.resolve,
    media,
    suggestNext,
    adapters: {
      direct_audio: createAudioAdapter(),
      youtube_embed: createYouTubeAdapter({ getHost: () => youtubeHost }),
    },
  });
  controller.init();
  bindMediaActions({
    play: () => store.dispatch(playerActions.play()),
    pause: () => store.dispatch(playerActions.pause()),
    nexttrack: () => store.dispatch(playerActions.next()),
    previoustrack: previousOrRestart,
    seekto: (details) => seek(details.seekTime ?? 0),
    seekbackward: (details) => seek(getPosition() - (details.seekOffset ?? 10)),
    seekforward: (details) => seek(getPosition() + (details.seekOffset ?? 10)),
    stop: () => controller?.stop(),
  });
}

/** Registers provider tracks (search results, pasted links) so the player can queue them. */
export function registerStreamTracks(tracks) {
  if (!store) return [];
  const resolver = createSourceResolver({ api: streamsApi, catalogue, getState: store.getState, dispatch: store.dispatch });
  resolver.registerSources(tracks);
  return tracks.map((t) => t.id).filter((id) => catalogue.getTrack(id));
}
