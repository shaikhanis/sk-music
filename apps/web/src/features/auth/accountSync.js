import { createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { loadGuestLibrary } from '../../app/persistence.js';
import { api, onSessionEnded, setAccessToken } from '../../services/api/client.js';
import { catalogue } from '../../services/engine.js';
import { createDemoLibrary, libraryActions as L } from '../library/librarySlice.js';
import { settingsActions } from '../settings/settingsSlice.js';
import { streamsActions } from '../streams/streamsSlice.js';
import { showToast } from '../ui/uiSlice.js';
import { authActions, bootstrapAuth, login, logout, register } from './authSlice.js';

/**
 * Keeps the signed-in account and the local Redux state in step.
 * - After sign-in: optionally imports this device's guest library, then loads the account.
 * - While signed in: every library/settings change is applied locally at once (the UI stays
 *   instant) and sent to the API; on failure the account is re-loaded so nothing drifts.
 * - After sign-out: the account's data is removed from this device.
 * Guests never talk to the API.
 */
export const accountSync = createListenerMiddleware();
const start = accountSync.startListening;

/** The app calls a link-shared playlist "link"; the API calls it "public". */
const toServerVisibility = (v) => (v === 'link' ? 'public' : v);
const fromServerVisibility = (v) => (v === 'public' ? 'link' : v);
const isExternal = (id) => /^(youtube|jamendo):/.test(id);
const snapshot = (id) => (isExternal(id) ? catalogue.getTrack(id) ?? undefined : undefined);
const snapshots = (ids) => ids.filter(isExternal).map((id) => catalogue.getTrack(id)).filter(Boolean);
const SERVER_SETTINGS = ['theme', 'motion', 'allowYouTube', 'rememberHistory', 'rememberSearches', 'personalised', 'autoplay', 'smartContinue', 'voiceLanguage', 'preferredLanguages', 'favouriteGenres'];
const LIKEABLE = { toggleLike: 'track', setLiked: 'track', toggleFollowArtist: 'artist', toggleSaveAlbum: 'album', toggleSaveMovie: 'movie' };
const listFor = { track: 'likedTrackIds', artist: 'followedArtistIds', album: 'savedAlbumIds', movie: 'savedMovieIds' };

/**
 * Playlists created while signed in keep their local id (pl-…) for the rest of the session, so an
 * open playlist page never breaks; calls wait for, then use, the server id. A reload loads server ids.
 */
const idMap = new Map();
const serverId = async (id) => (idMap.has(id) ? idMap.get(id) : id);
/** The server id for a playlist id held in Redux (waits if the playlist is still being created). */
export const resolvePlaylistId = serverId;
const guestLibrary = () => loadGuestLibrary(createDemoLibrary());

function registerTracks(tracks, dispatch) {
  if (!tracks?.length) return;
  catalogue.registerExternalTracks(tracks);
  const known = tracks.filter((t) => catalogue.getTrack(t.id));
  if (known.length) dispatch(streamsActions.addTracks(known));
}

export async function loadAccount({ dispatch, getState }) {
  dispatch(authActions.setSyncing(true));
  try {
    const [library, playlists, history, searches, me] = await Promise.all([api('/library'), api('/playlists'), api('/history?limit=100'), api('/history/searches'), api('/users/me')]);
    registerTracks([...library.tracks, ...playlists.tracks, ...history.tracks], dispatch);
    const known = (id) => Boolean(catalogue.getTrack(id));
    dispatch(
      L.hydrateFromServer({
        likedTrackIds: library.likedTrackIds.filter(known),
        followedArtistIds: library.followedArtistIds,
        savedAlbumIds: library.savedAlbumIds,
        savedMovieIds: library.savedMovieIds,
        playlists: playlists.items.map((p) => ({ id: p.id, name: p.title, description: p.description, trackIds: p.trackIds.filter(known), visibility: fromServerVisibility(p.visibility), collaborative: p.collaborative, createdAt: p.createdAt, updatedAt: p.updatedAt, canEdit: p.canEdit, isOwner: p.isOwner, shareId: p.shareId ?? null })),
        history: history.items.filter((h) => known(h.trackId)).map((h) => ({ trackId: h.trackId, at: h.at })),
        recentSearches: searches.map((s) => s.query).slice(0, 8),
      }),
    );
    const s = me.settings ?? {};
    const local = getState().settings;
    dispatch(settingsActions.updateSettings({ displayName: me.displayName, ...Object.fromEntries(SERVER_SETTINGS.filter((k) => k in s && k in local).map((k) => [k, s[k]])) }));
    dispatch(authActions.setUser(me));
    dispatch(authActions.setSyncError(null));
  } catch (err) {
    dispatch(authActions.setSyncError(err.message));
  } finally {
    dispatch(authActions.setSyncing(false));
  }
}

/** Re-reads the whole account (e.g. after joining a family, whose playlists then appear). */
export const reloadAccount = () => (dispatch, getState) => loadAccount({ dispatch, getState });

async function guarded(api_, { dispatch, getState }, what) {
  try {
    return await api_();
  } catch (err) {
    if (err.status === 401) return undefined; // session ended; handled by onSessionEnded
    dispatch(showToast(`Could not save ${what} to your account: ${err.message}`, 'error'));
    await loadAccount({ dispatch, getState });
    return undefined;
  }
}

/** Ends the session on this device only (e.g. after the account was deleted on the server). */
export function endLocalSession(dispatch) {
  setAccessToken(null);
  idMap.clear();
  dispatch(authActions.sessionEnded());
  dispatch(L.restoreGuest(guestLibrary()));
}

export function setupAccountSync(store) {
  onSessionEnded(() => {
    store.dispatch(authActions.sessionEnded());
    idMap.clear();
    store.dispatch(L.restoreGuest(guestLibrary()));
    store.dispatch(showToast('You were signed out.', 'info'));
  });
  store.dispatch(bootstrapAuth());
}

const signedIn = (state) => state.auth.status === 'signedIn';

// ----- Sign in / out -----
start({
  matcher: isAnyOf(login.fulfilled, register.fulfilled),
  effect: async (action, api_) => {
    const { importGuest } = action.meta.arg ?? {};
    if (importGuest) {
      const lib = api_.getOriginalState().library;
      const ids = [...lib.likedTrackIds, ...lib.history.map((h) => h.trackId), ...lib.playlists.flatMap((p) => p.trackIds)];
      await guarded(
        () =>
          api('/library/import', {
            method: 'POST',
            body: {
              likedTrackIds: lib.likedTrackIds.filter((id) => catalogue.getTrack(id)).slice(0, 2000),
              savedAlbumIds: lib.savedAlbumIds.slice(0, 500),
              followedArtistIds: lib.followedArtistIds.slice(0, 500),
              savedMovieIds: lib.savedMovieIds.slice(0, 500),
              history: lib.history.filter((h) => catalogue.getTrack(h.trackId)).slice(0, 500).map((h) => ({ trackId: h.trackId, at: new Date(h.at).toISOString() })),
              playlists: lib.playlists.slice(0, 100).map((p) => ({ title: p.name, description: p.description ?? '', trackIds: p.trackIds.filter((id) => catalogue.getTrack(id)).slice(0, 1000) })),
              tracks: snapshots(ids).slice(0, 500),
            },
          }),
        api_,
        'this device’s library',
      );
    }
    await loadAccount(api_);
  },
});

start({
  actionCreator: bootstrapAuth.fulfilled,
  effect: async (action, api_) => {
    if (action.payload.user) await loadAccount(api_);
  },
});

start({
  matcher: isAnyOf(logout.fulfilled, logout.rejected),
  effect: async (_a, { dispatch }) => {
    idMap.clear();
    dispatch(L.restoreGuest(guestLibrary()));
  },
});

// ----- Library -----
start({
  matcher: isAnyOf(L.toggleLike, L.setLiked, L.toggleFollowArtist, L.toggleSaveAlbum, L.toggleSaveMovie),
  effect: async (action, api_) => {
    if (!signedIn(api_.getState())) return;
    const name = action.type.split('/')[1];
    const kind = LIKEABLE[name];
    const id = name === 'setLiked' ? action.payload.trackId : action.payload;
    const saved = api_.getState().library[listFor[kind]].includes(id);
    const path = `/library/${kind}/${encodeURIComponent(id)}`;
    await guarded(() => (saved ? api(path, { method: 'PUT', body: kind === 'track' && snapshot(id) ? { track: snapshot(id) } : {} }) : api(path, { method: 'DELETE' })), api_, 'your library');
  },
});

start({
  actionCreator: L.createPlaylist,
  effect: async ({ payload }, api_) => {
    if (!signedIn(api_.getState())) return;
    const pending = guarded(
      () => api('/playlists', { method: 'POST', body: { title: payload.name, description: payload.description ?? '', trackIds: payload.trackIds, tracks: snapshots(payload.trackIds) } }),
      api_,
      'the playlist',
    ).then((created) => created?.id ?? null);
    idMap.set(payload.id, pending);
    const id = await pending;
    if (id) idMap.set(payload.id, id);
  },
});

start({
  actionCreator: L.updatePlaylist,
  effect: async ({ payload: { id, changes } }, api_) => {
    if (!signedIn(api_.getState())) return;
    const body = {};
    if ('name' in changes) body.title = String(changes.name).trim().slice(0, 80) || 'Untitled playlist';
    if ('description' in changes) body.description = String(changes.description ?? '').slice(0, 300);
    if ('visibility' in changes) body.visibility = toServerVisibility(changes.visibility);
    if ('collaborative' in changes) body.collaborative = Boolean(changes.collaborative);
    const saved = await guarded(async () => api(`/playlists/${await serverId(id)}`, { method: 'PATCH', body }), api_, 'the playlist');
    if (saved) api_.dispatch(L.applyServerPlaylist({ id, shareId: saved.shareId ?? null, canEdit: saved.canEdit, isOwner: saved.isOwner }));
  },
});

start({
  actionCreator: L.deletePlaylist,
  effect: async ({ payload: id }, api_) => {
    if (signedIn(api_.getState())) await guarded(async () => api(`/playlists/${await serverId(id)}`, { method: 'DELETE' }), api_, 'the playlist');
  },
});

start({
  actionCreator: L.addTracksToPlaylist,
  effect: async ({ payload: { id, trackIds } }, api_) => {
    if (signedIn(api_.getState())) await guarded(async () => api(`/playlists/${await serverId(id)}/tracks`, { method: 'POST', body: { trackIds, tracks: snapshots(trackIds) } }), api_, 'the playlist');
  },
});

start({
  matcher: isAnyOf(L.removeTrackFromPlaylist, L.moveTrackInPlaylist),
  effect: async ({ payload: { id } }, api_) => {
    if (!signedIn(api_.getState())) return;
    const p = api_.getState().library.playlists.find((x) => x.id === id);
    if (p) await guarded(async () => api(`/playlists/${await serverId(id)}/tracks`, { method: 'PUT', body: { trackIds: p.trackIds } }), api_, 'the playlist order');
  },
});

// ----- History and searches -----
start({
  actionCreator: L.recordPlay,
  effect: async ({ payload: trackId }, api_) => {
    const state = api_.getState();
    if (!signedIn(state) || !state.settings.rememberHistory || !trackId) return;
    const track = catalogue.getTrack(trackId);
    await guarded(() => api('/history', { method: 'POST', body: { trackId, provider: isExternal(trackId) ? trackId.split(':')[0] : null, ...(isExternal(trackId) && track ? { track } : {}) } }), api_, 'your history');
  },
});
start({ actionCreator: L.clearHistory, effect: async (_a, api_) => signedIn(api_.getState()) && guarded(() => api('/history', { method: 'DELETE' }), api_, 'your history') });
start({
  actionCreator: L.addRecentSearch,
  effect: async ({ payload }, api_) => {
    const state = api_.getState();
    if (signedIn(state) && state.settings.rememberSearches) await guarded(() => api('/history/searches', { method: 'POST', body: { query: String(payload).trim().slice(0, 120) } }), api_, 'your searches');
  },
});
start({ actionCreator: L.clearRecentSearches, effect: async (_a, api_) => signedIn(api_.getState()) && guarded(() => api('/history/searches', { method: 'DELETE' }), api_, 'your searches') });

// ----- Settings -----
start({
  matcher: isAnyOf(settingsActions.updateSettings, settingsActions.toggleListValue),
  effect: async (action, api_) => {
    if (!signedIn(api_.getState()) || api_.getState().auth.syncing) return;
    const s = api_.getState().settings;
    const changed = action.type.endsWith('toggleListValue') ? [action.payload.key] : Object.keys(action.payload);
    const settings = Object.fromEntries(changed.filter((k) => SERVER_SETTINGS.includes(k)).map((k) => [k, s[k]]));
    const body = { ...(Object.keys(settings).length ? { settings } : {}), ...(changed.includes('displayName') ? { displayName: s.displayName } : {}) };
    if (!Object.keys(body).length) return;
    // Debounce rapid toggles (e.g. dragging through options).
    api_.cancelActiveListeners();
    await api_.delay(400);
    const user = await guarded(() => api('/users/me', { method: 'PATCH', body }), api_, 'your settings');
    if (user) api_.dispatch(authActions.setUser(user));
  },
});
