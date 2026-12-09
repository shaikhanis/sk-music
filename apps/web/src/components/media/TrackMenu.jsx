import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Disc3, Film, Heart, HeartCrack, ListEnd, ListPlus, ListStart, User } from 'lucide-react';
import { Menu } from '../ui/Menu.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';

/** Where "Go to artist" leads: the SK artist page, or the artist's music page for newer songs. */
function artistRoute(track) {
  const id = track?.artistIds?.[0];
  if (id) return `/artist/${id}`;
  const providerArtist = track?.refs?.artistId;
  if (providerArtist && /^\d+$/.test(providerArtist)) return `/discover/artist/${providerArtist}`;
  return null;
}

function albumRoute(track) {
  if (track?.movieId) return { to: `/movie/${track.movieId}`, label: 'Go to film', icon: Film };
  if (track?.albumId) return { to: `/album/${track.albumId}`, label: 'Go to album', icon: Disc3 };
  const collection = track?.refs?.collectionId;
  if (collection && /^\d+$/.test(collection)) return { to: `/discover/album/${collection}`, label: 'Go to album', icon: Disc3 };
  return null;
}

/** The one "more" menu for a track, used by lists, cards and the player. */
export function TrackMenu({ track, extraItems = [], size = 'sm' }) {
  const navigate = useNavigate();
  const liked = useSelector((s) => s.library.likedTrackIds.includes(track.id));
  const { playNext, addToQueue, openAddToPlaylist, toggleLike } = useTrackActions();
  const artistTo = artistRoute(track);
  const album = albumRoute(track);

  const items = [
    { label: 'Play next', icon: ListStart, onSelect: () => playNext([track.id]) },
    { label: 'Add to queue', icon: ListEnd, onSelect: () => addToQueue([track.id]) },
    { label: 'Add to playlist…', icon: ListPlus, onSelect: () => openAddToPlaylist([track.id]) },
    { label: liked ? 'Remove from Liked Songs' : 'Save to Liked Songs', icon: liked ? HeartCrack : Heart, onSelect: () => toggleLike(track.id) },
    artistTo && { label: 'Go to artist', icon: User, onSelect: () => navigate(artistTo) },
    album && { label: album.label, icon: album.icon, onSelect: () => navigate(album.to) },
    ...extraItems,
  ].filter(Boolean);

  return <Menu label={`More options for ${track.title}`} items={items} size={size} />;
}
