/**
 * Local persistence. Guests keep everything in this browser's localStorage. While signed in,
 * the account's library lives on the server: it is never written here, and the device's guest
 * library is left untouched so it returns after signing out.
 */
import { freshResolutions } from '../features/streams/streamsSlice.js';

const KEY = 'sk-music-universe/v1';

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Merges only known keys whose types match the defaults, so stale or tampered data cannot break the app. */
function mergeKnown(defaults, saved) {
  if (!isObject(saved)) return defaults;
  const out = { ...defaults };
  for (const [key, value] of Object.entries(defaults)) {
    if (!(key in saved)) continue;
    const incoming = saved[key];
    if (Array.isArray(value) ? Array.isArray(incoming) : typeof incoming === typeof value || value === null) out[key] = incoming;
  }
  return out;
}

export function loadState(defaults) {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return undefined;
    const saved = JSON.parse(raw);
    return {
      library: mergeKnown(defaults.library, saved.library),
      settings: mergeKnown(defaults.settings, saved.settings),
      family: mergeKnown(defaults.family, saved.family),
      admin: { ...defaults.admin, flags: mergeKnown(defaults.admin.flags, saved.admin?.flags) },
      player: { ...mergeKnown(defaults.player, saved.player), isPlaying: false, queueOpen: false, fullscreen: false },
      streams: { tracks: isObject(saved.streams?.tracks) ? saved.streams.tracks : {}, resolutions: freshResolutions(isObject(saved.streams?.resolutions) ? saved.streams.resolutions : {}) },
    };
  } catch {
    return undefined;
  }
}

/** The guest library saved on this device, validated against the defaults. */
export function loadGuestLibrary(defaults) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    return saved?.library ? mergeKnown(defaults, saved.library) : undefined;
  } catch {
    return undefined;
  }
}

function savedLibrary() {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? 'null')?.library;
  } catch {
    return undefined;
  }
}

export function saveState(state) {
  try {
    const signedIn = state.auth?.status === 'signedIn';
    const { queue, baseQueue, index, shuffle, repeat, volume, muted, context, suggestedIds } = state.player;
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        library: signedIn ? savedLibrary() : state.library,
        settings: state.settings,
        family: state.family,
        admin: { flags: state.admin.flags },
        player: { queue, baseQueue, index, shuffle, repeat, volume, muted, context, suggestedIds },
        streams: state.streams,
      }),
    );
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working in memory.
  }
}

export function clearSavedState() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
