import { useSelector } from 'react-redux';
import { selectSignedIn } from '../../features/auth/authSlice.js';
import { ListMusic, Plus } from 'lucide-react';
import { MediaCard } from '../../components/media/Cards.jsx';
import { PlaylistCover } from '../../components/artwork/Artwork.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { relativeTime, trackArtwork } from '../../utils/media.js';

/** The listener's own playlists (this device, or their account when signed in). */
export default function PlaylistsPage() {
  useDocumentTitle('My Playlists');
  const playlists = useSelector((s) => s.library.playlists);
  const signedIn = useSelector(selectSignedIn);
  return (
    <div className="sk-page">
      <header className="sk-page-head sk-page-head--row">
        <div>
          <p className="sk-eyebrow">Your library</p>
          <h1 className="sk-page-head__title">My Playlists</h1>
          <p className="sk-muted">{signedIn ? 'Saved to your SK account.' : 'Saved on this device. Sign in to keep them across devices.'}</p>
        </div>
        <div className="sk-page-head__actions">
          <Button variant="primary" icon={Plus} to="/library?new=1">
            New playlist
          </Button>
        </div>
      </header>
      {playlists.length ? (
        <div className="sk-grid-cards">
          {playlists.map((p) => (
            <MediaCard
              key={p.id}
              to={`/playlist/${p.id}`}
              seed={p.id}
              cover={<PlaylistCover seed={p.id} trackIds={p.trackIds} artworkOf={trackArtwork} />}
              title={p.name}
              subtitle={`${p.trackIds.length} ${p.trackIds.length === 1 ? 'song' : 'songs'} · updated ${relativeTime(p.updatedAt)}`}
              trackIds={p.trackIds}
              context={{ type: 'user-playlist', id: p.id, label: p.name }}
            />
          ))}
        </div>
      ) : (
        <EmptyState icon={ListMusic} title="No playlists yet" action={<Button icon={Plus} to="/library?new=1">Create one</Button>}>
          Group songs for a mood, a trip or a person. You can also ask SK: “make a playlist for a long drive”.
        </EmptyState>
      )}
    </div>
  );
}
