import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Disc3, Film, Heart, HeartCrack, ListEnd, ListPlus, ListStart, Radio, Share2, User } from 'lucide-react';
import { Menu } from '../ui/Menu.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { engine } from '../../services/engine.js';

/** The standard "more" menu for a track, used by lists, cards and the player. */
export function TrackMenu({ track, extraItems = [], size = 'sm' }) {
  const navigate = useNavigate();
  const liked = useSelector((s) => s.library.likedTrackIds.includes(track.id));
  const { playNext, addToQueue, openAddToPlaylist, toggleLike, share, playList } = useTrackActions();

  const items = [
    { label: 'Play next', icon: ListStart, onSelect: () => playNext([track.id]) },
    { label: 'Add to queue', icon: ListEnd, onSelect: () => addToQueue([track.id]) },
    { label: 'Add to playlist…', icon: ListPlus, onSelect: () => openAddToPlaylist([track.id]) },
    { label: liked ? 'Remove from Liked Songs' : 'Save to Liked Songs', icon: liked ? HeartCrack : Heart, onSelect: () => toggleLike(track.id) },
    {
      label: 'Start song radio',
      icon: Radio,
      onSelect: () => playList([track.id, ...engine.recommend.similarTracks(track.id, 20)], 0, { type: 'radio', id: track.id, label: `${track.title} radio` }),
    },
    { label: 'Go to artist', icon: User, onSelect: () => navigate(`/artist/${track.artistIds[0]}`) },
    track.movieId && { label: 'Go to film', icon: Film, onSelect: () => navigate(`/movie/${track.movieId}`) },
    track.albumId && !track.movieId && { label: 'Go to album', icon: Disc3, onSelect: () => navigate(`/album/${track.albumId}`) },
    { label: 'Copy link', icon: Share2, onSelect: () => share(track.movieId ? `/movie/${track.movieId}` : `/artist/${track.artistIds[0]}`, track.title) },
    ...extraItems,
  ].filter(Boolean);

  return <Menu label={`More options for ${track.title}`} items={items} size={size} />;
}
