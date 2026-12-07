import { createSlice, nanoid } from '@reduxjs/toolkit';

const now = () => new Date().toISOString();
const MAX_HISTORY = 200;

export function createEmptyLibrary() {
  return { likedTrackIds: [], followedArtistIds: [], savedAlbumIds: [], savedMovieIds: [], playlists: [], history: [], recentSearches: [], savedSearches: [] };
}

/** A small, clearly-labelled demo profile so first-time visitors see a living library. */
export function createDemoLibrary() {
  const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
  return {
    likedTrackIds: ['lag-ja-gale', 'kun-faya-kun', 'tum-se-hi', 'pal-pal-dil-ke-paas', 'channa-mereya', 'perfect', 'kabira'],
    followedArtistIds: ['arijit-singh', 'kishore-kumar', 'shreya-ghoshal'],
    savedAlbumIds: ['rockstar-ost', 'divide'],
    savedMovieIds: ['ddlj', 'rockstar'],
    playlists: [
      {
        id: 'pl-evening-chai',
        name: 'Evening Chai',
        description: 'Slow songs for the 6 pm cup.',
        trackIds: ['hothon-se-chhu-lo-tum', 'kadhal-rojave', 'tum-ho', 'yellow', 'khaabon-ke-parinday', 'malare'],
        visibility: 'private',
        collaborative: false,
        createdAt: minutesAgo(60 * 24 * 12),
        updatedAt: minutesAgo(60 * 24 * 2),
      },
      {
        id: 'pl-weekend-drive',
        name: 'Weekend Drive',
        description: 'Highway songs for Lonavala trips.',
        trackIds: ['musafir-hoon-yaaron', 'ilahi', 'wake-me-up', 'zindagi-ek-safar-hai-suhana', 'chaiyya-chaiyya'],
        visibility: 'family',
        collaborative: true,
        createdAt: minutesAgo(60 * 24 * 30),
        updatedAt: minutesAgo(60 * 24 * 5),
      },
    ],
    history: [
      { trackId: 'kesariya', at: minutesAgo(35) },
      { trackId: 'chingari-koi-bhadke', at: minutesAgo(42) },
      { trackId: 'blinding-lights', at: minutesAgo(60 * 5) },
      { trackId: 'kun-faya-kun', at: minutesAgo(60 * 6) },
      { trackId: 'tujhe-dekha-to', at: minutesAgo(60 * 26) },
      { trackId: 'naatu-naatu', at: minutesAgo(60 * 27) },
      { trackId: 'someone-like-you', at: minutesAgo(60 * 50) },
      { trackId: 'zingaat', at: minutesAgo(60 * 52) },
    ],
    recentSearches: ['Arijit Singh', 'songs from Rockstar', '90s romantic'],
    savedSearches: [{ id: 'ss-1', query: 'Kishore Kumar romantic songs', createdAt: minutesAgo(60 * 24 * 3) }],
  };
}

const toggleIn = (list, id) => {
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else list.push(id);
  return i < 0;
};

const librarySlice = createSlice({
  name: 'library',
  initialState: createDemoLibrary(),
  reducers: {
    toggleLike(state, { payload: trackId }) {
      toggleIn(state.likedTrackIds, trackId);
    },
    setLiked(state, { payload: { trackId, liked } }) {
      const has = state.likedTrackIds.includes(trackId);
      if (liked && !has) state.likedTrackIds.push(trackId);
      if (!liked && has) state.likedTrackIds = state.likedTrackIds.filter((id) => id !== trackId);
    },
    toggleFollowArtist(state, { payload: artistId }) {
      toggleIn(state.followedArtistIds, artistId);
    },
    toggleSaveAlbum(state, { payload: albumId }) {
      toggleIn(state.savedAlbumIds, albumId);
    },
    toggleSaveMovie(state, { payload: movieId }) {
      toggleIn(state.savedMovieIds, movieId);
    },
    createPlaylist: {
      reducer(state, { payload }) {
        state.playlists.unshift(payload);
      },
      prepare({ name, description = '', trackIds = [], visibility = 'private' }) {
        const stamp = now();
        return {
          payload: {
            id: `pl-${nanoid(8)}`,
            name: name.trim().slice(0, 80) || 'Untitled playlist',
            description: description.trim().slice(0, 300),
            trackIds: [...new Set(trackIds)],
            visibility,
            collaborative: false,
            createdAt: stamp,
            updatedAt: stamp,
          },
        };
      },
    },
    updatePlaylist(state, { payload: { id, changes } }) {
      const playlist = state.playlists.find((p) => p.id === id);
      if (!playlist) return;
      const allowed = ['name', 'description', 'visibility', 'collaborative'];
      for (const key of allowed) if (key in changes) playlist[key] = changes[key];
      playlist.name = String(playlist.name).trim().slice(0, 80) || 'Untitled playlist';
      playlist.description = String(playlist.description ?? '').slice(0, 300);
      playlist.updatedAt = now();
    },
    deletePlaylist(state, { payload: id }) {
      state.playlists = state.playlists.filter((p) => p.id !== id);
    },
    addTracksToPlaylist(state, { payload: { id, trackIds } }) {
      const playlist = state.playlists.find((p) => p.id === id);
      if (!playlist) return;
      for (const trackId of trackIds) if (!playlist.trackIds.includes(trackId)) playlist.trackIds.push(trackId);
      playlist.updatedAt = now();
    },
    removeTrackFromPlaylist(state, { payload: { id, trackId } }) {
      const playlist = state.playlists.find((p) => p.id === id);
      if (!playlist) return;
      playlist.trackIds = playlist.trackIds.filter((t) => t !== trackId);
      playlist.updatedAt = now();
    },
    moveTrackInPlaylist(state, { payload: { id, from, to } }) {
      const playlist = state.playlists.find((p) => p.id === id);
      if (!playlist || to < 0 || to >= playlist.trackIds.length) return;
      const [moved] = playlist.trackIds.splice(from, 1);
      playlist.trackIds.splice(to, 0, moved);
      playlist.updatedAt = now();
    },
    recordPlay(state, { payload: trackId }) {
      if (state.history[0]?.trackId === trackId) return;
      state.history.unshift({ trackId, at: now() });
      if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
    },
    clearHistory(state) {
      state.history = [];
    },
    addRecentSearch(state, { payload: query }) {
      const q = query.trim().slice(0, 120);
      if (!q) return;
      state.recentSearches = [q, ...state.recentSearches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 8);
    },
    clearRecentSearches(state) {
      state.recentSearches = [];
    },
    toggleSavedSearch(state, { payload: query }) {
      const q = query.trim().slice(0, 120);
      const existing = state.savedSearches.find((s) => s.query.toLowerCase() === q.toLowerCase());
      if (existing) state.savedSearches = state.savedSearches.filter((s) => s !== existing);
      else if (q) state.savedSearches.unshift({ id: `ss-${nanoid(6)}`, query: q, createdAt: now() });
    },
    resetLibrary() {
      return createDemoLibrary();
    },
    /** Replaces the library with the signed-in account's data from the server. */
    hydrateFromServer(state, { payload }) {
      state.likedTrackIds = payload.likedTrackIds;
      state.followedArtistIds = payload.followedArtistIds;
      state.savedAlbumIds = payload.savedAlbumIds;
      state.savedMovieIds = payload.savedMovieIds;
      state.playlists = payload.playlists;
      state.history = payload.history;
      state.recentSearches = payload.recentSearches;
    },
    /** Server-owned playlist fields (share link id, permissions) after a save. */
    applyServerPlaylist(state, { payload: { id, shareId, canEdit, isOwner } }) {
      const p = state.playlists.find((x) => x.id === id);
      if (!p) return;
      if (shareId !== undefined) p.shareId = shareId;
      if (canEdit !== undefined) p.canEdit = canEdit;
      if (isOwner !== undefined) p.isOwner = isOwner;
    },
    /** After signing out, nothing of the account stays: the device's own guest library returns. */
    restoreGuest(_state, { payload }) {
      return payload ?? createEmptyLibrary();
    },
  },
});

export const libraryActions = librarySlice.actions;
export default librarySlice.reducer;
