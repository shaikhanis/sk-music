import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { selectSignedIn } from '../../features/auth/authSlice.js';
import { Bookmark, Heart, History, ListMusic, Plus, Search, Trash2, Upload, Users } from 'lucide-react';
import { MediaCard, ArtistCard, MovieCard } from '../../components/media/Cards.jsx';
import { PlaylistCover } from '../../components/artwork/Artwork.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { DemoNotice, EmptyState, TabPanel, Tabs } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { relativeTime, trackArtwork } from '../../utils/media.js';

function CreatePlaylistModal({ open, onClose }) {
  const signedIn = useSelector(selectSignedIn);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const action = libraryActions.createPlaylist({ name, description });
    dispatch(action);
    dispatch(showToast(`Created “${action.payload.name}”`, 'success'));
    onClose();
    navigate(`/playlist/${action.payload.id}`);
  };
  return (
    <Modal open={open} onClose={onClose} title="Create a playlist" description={signedIn ? 'Saved to your SK account.' : 'Saved on this device. Sign in to keep playlists across devices.'}>
      <form className="sk-form" onSubmit={submit}>
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="new-pl-name">
            Name
          </label>
          <input id="new-pl-name" className="sk-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Rainy Monday" required data-autofocus />
        </div>
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="new-pl-desc">
            Description <span className="sk-subtle">(optional)</span>
          </label>
          <textarea id="new-pl-desc" className="sk-textarea" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        </div>
        <div className="sk-form__actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" icon={Plus}>
            Create
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function LibraryPage() {
  useDocumentTitle('Your Library');
  const dispatch = useDispatch();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('playlists');
  const [creating, setCreating] = useState(false);
  const library = useSelector((s) => s.library);
  const familyPlaylists = useSelector((s) => s.family.playlists);

  // “New playlist” links arrive as /library?new=1: open the dialog, then tidy the URL.
  const wantsNew = params.get('new') === '1';
  if (wantsNew && !creating) setCreating(true);
  useEffect(() => {
    if (!wantsNew) return;
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
  }, [wantsNew, params, setParams]);

  const artists = catalogue.getArtists(library.followedArtistIds);
  const albums = library.savedAlbumIds.map((id) => catalogue.getAlbum(id)).filter(Boolean);
  const movies = catalogue.getMovies(library.savedMovieIds);

  const tabs = [
    { id: 'playlists', label: 'Playlists', count: library.playlists.length },
    { id: 'artists', label: 'Artists', count: artists.length },
    { id: 'albums', label: 'Albums & films', count: albums.length + movies.length },
    { id: 'searches', label: 'Saved searches', count: library.savedSearches.length },
    { id: 'uploads', label: 'Uploads' },
  ];

  return (
    <div className="sk-page">
      <header className="sk-page-head sk-page-head--row">
        <div>
          <p className="sk-eyebrow">Your library</p>
          <h1 className="sk-page-head__title">Everything you keep</h1>
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          New playlist
        </Button>
      </header>

      <div className="sk-quick-links">
        <Link to="/library/liked" className="sk-quick-link sk-quick-link--liked">
          <Heart size={22} aria-hidden="true" />
          <span>
            <strong>Liked Songs</strong>
            <span className="sk-subtle">{library.likedTrackIds.length} songs</span>
          </span>
        </Link>
        <Link to="/library/history" className="sk-quick-link">
          <History size={22} aria-hidden="true" />
          <span>
            <strong>History</strong>
            <span className="sk-subtle">{library.history.length} plays</span>
          </span>
        </Link>
        <Link to="/family" className="sk-quick-link">
          <Users size={22} aria-hidden="true" />
          <span>
            <strong>Family Room</strong>
            <span className="sk-subtle">{familyPlaylists.length} shared playlists</span>
          </span>
        </Link>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Library sections" />

      {tab === 'playlists' && (
        <TabPanel id="playlists">
          {library.playlists.length ? (
            <div className="sk-grid-cards">
              {library.playlists.map((p) => (
                <MediaCard
                  key={p.id}
                  to={`/playlist/${p.id}`}
                  seed={p.id}
                  cover={<PlaylistCover seed={p.id} trackIds={p.trackIds} artworkOf={trackArtwork} />}
                  title={p.name}
                  subtitle={`${p.trackIds.length} songs · updated ${relativeTime(p.updatedAt)}`}
                  trackIds={p.trackIds}
                  context={{ type: 'user-playlist', id: p.id, label: p.name }}
                />
              ))}
            </div>
          ) : (
            <EmptyState icon={ListMusic} title="No playlists yet" action={<Button icon={Plus} onClick={() => setCreating(true)}>Create one</Button>}>
              Group songs for a mood, a trip or a person.
            </EmptyState>
          )}
        </TabPanel>
      )}

      {tab === 'artists' && (
        <TabPanel id="artists">
          {artists.length ? (
            <div className="sk-grid-cards sk-grid-cards--artists">
              {artists.map((a) => (
                <ArtistCard key={a.id} artist={a} />
              ))}
            </div>
          ) : (
            <EmptyState title="You are not following anyone yet" action={<Button to="/artists">Browse Singer Universe</Button>}>
              Follow artists to shape your mixes.
            </EmptyState>
          )}
        </TabPanel>
      )}

      {tab === 'albums' && (
        <TabPanel id="albums">
          {albums.length + movies.length ? (
            <div className="sk-grid-cards">
              {albums.map((a) => (
                <MediaCard key={a.id} to={a.movieId ? `/movie/${a.movieId}` : `/album/${a.id}`} seed={a.id} title={a.title} subtitle={`${a.type === 'soundtrack' ? 'Soundtrack' : 'Album'} · ${a.year}`} trackIds={a.trackIds} context={{ type: 'album', id: a.id, label: a.title }} />
              ))}
              {movies.map((m) => (
                <MovieCard key={m.id} movie={m} />
              ))}
            </div>
          ) : (
            <EmptyState icon={Bookmark} title="Nothing saved yet" action={<Button to="/movies">Browse Movie Music</Button>}>
              Save albums and film soundtracks to find them here.
            </EmptyState>
          )}
        </TabPanel>
      )}

      {tab === 'searches' && (
        <TabPanel id="searches">
          {library.savedSearches.length ? (
            <ul className="sk-saved-searches">
              {library.savedSearches.map((s) => (
                <li key={s.id} className="sk-saved-searches__item">
                  <Search size={18} aria-hidden="true" />
                  <Link className="sk-saved-searches__link" to={`/search?q=${encodeURIComponent(s.query)}`}>
                    {s.query}
                  </Link>
                  <span className="sk-subtle">{relativeTime(s.createdAt)}</span>
                  <IconButton icon={Trash2} size="sm" label={`Remove saved search ${s.query}`} onClick={() => dispatch(libraryActions.toggleSavedSearch(s.query))} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Search} title="No saved searches" action={<Button to="/search">Go to Search</Button>}>
              Use “Save search” on any results page.
            </EmptyState>
          )}
        </TabPanel>
      )}

      {tab === 'uploads' && (
        <TabPanel id="uploads">
          <EmptyState icon={Upload} title="Personal uploads arrive in Phase 4">
            Uploading your own audio needs real accounts, private storage with signed links and upload scanning. Until then nothing can be uploaded, so this button is intentionally absent.
          </EmptyState>
          <DemoNotice compact>Uploads will stay private to you and the family room members you invite.</DemoNotice>
        </TabPanel>
      )}

      <CreatePlaylistModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
