import { catalogue } from '../services/engine.js';

/** Artwork seed so every track on the same album or soundtrack shares one cover. */
export const artSeed = (track) => (track ? track.albumId ?? track.movieId ?? track.id : 'sk');

const PROVIDER_KIND = { youtube: 'YouTube', jamendo: 'Jamendo' };

export function sourceOf(track) {
  if (!track) return null;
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
