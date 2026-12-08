import { catalogue } from '../services/engine.js';

/** Artwork seed so every track on the same album or soundtrack shares one cover. */
export const artSeed = (track) => (track ? track.albumId ?? track.movieId ?? track.id : 'sk');

const PROVIDER_KIND = { youtube: 'YouTube', jamendo: 'Jamendo', archive: 'Free release' };

/** Page of a free netlabel release (Internet Archive). */
export const freeReleasePath = (id) => `/free/release/${encodeURIComponent(id)}`;

export function sourceOf(track) {
  if (!track) return null;
  if (track.provider === 'itunes') {
    const id = track.refs?.collectionId;
    return { label: track.movieTitle ?? track.album ?? 'Single', to: id ? `/discover/album/${id}` : null, kind: track.movieTitle ? 'Film' : 'Album' };
  }
  if (track.provider === 'archive') {
    const id = track.sourceMeta?.itemId;
    return { label: track.album ?? 'Free release', to: id ? freeReleasePath(id) : null, kind: PROVIDER_KIND.archive };
  }
  if (PROVIDER_KIND[track.provider]) {
    const label = track.album ?? track.sourceMeta?.channelTitle ?? PROVIDER_KIND[track.provider];
    return { label, to: null, kind: PROVIDER_KIND[track.provider] };
  }
  if (track.movieId) {
    const movie = catalogue.getMovie(track.movieId);
    return { label: movie.title, to: `/movie/${movie.id}`, kind: 'Film' };
  }
  if (track.albumId) {
    const album = catalogue.getAlbum(track.albumId);
    return { label: album.title, to: `/album/${album.id}`, kind: album.type === 'ep' ? 'EP' : 'Album' };
  }
  return { label: 'Single', to: null, kind: 'Single' };
}

export const totalDuration = (trackIds) => catalogue.getTracks(trackIds).reduce((sum, t) => sum + t.durationSec, 0);

export function relativeTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  const days = Math.floor(diff / 86400);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

/** Best real cover for a track: its own, its album's, or its film's soundtrack cover (null if none). */
export function trackArtwork(idOrTrack) {
  const t = typeof idOrTrack === 'string' ? catalogue.getTrack(idOrTrack) : idOrTrack;
  if (!t) return null;
  return t.artwork ?? (t.albumId ? catalogue.getAlbum(t.albumId)?.artwork : null) ?? (t.movieId ? catalogue.getMovie(t.movieId)?.artwork : null) ?? null;
}

/** Display string for a track's artists, for catalogue and provider tracks alike. */
export const trackArtists = (t) => (t?.artistIds?.length ? catalogue.names(t.artistIds).join(', ') : t?.artist ?? '');

/** True when the active source is Apple's 30-second preview. */
/**
 * A YouTube search for the song, opened on youtube.com in a new tab: the listener can always hear
 * the full song there, even when SK cannot find an official upload to play inside the app.
 */
export function youtubeSearchUrl(track) {
  if (!track?.title) return null;
  const artist = trackArtists(track).split(/\s*(?:,|&)\s*/)[0] ?? '';
  return `https://www.youtube.com/results?${new URLSearchParams({ search_query: `${track.title} ${artist}`.trim().slice(0, 150) })}`;
}

export const isPreviewSource = (sourceId) => typeof sourceId === 'string' && sourceId.startsWith('itunes-preview:');

/** Where an Apple song leads: its album (or film soundtrack) page in SK. */
export const discoverAlbumPath = (t) => (t?.refs?.collectionId ? `/discover/album/${t.refs.collectionId}` : null);
