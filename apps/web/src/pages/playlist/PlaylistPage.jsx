import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowDown, ArrowUp, Copy, Lock, Pencil, Play, Plus, Share2, Shuffle, Trash2, Users, X, Link as LinkIcon } from 'lucide-react';
import { formatTotalDuration } from '@sk/shared';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState, Switch } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { selectSignedIn } from '../../features/auth/authSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { relativeTime, totalDuration } from '../../utils/media.js';
import { NotInCatalogue } from '../system/NotFoundPage.jsx';

const VISIBILITY = {
  private: { label: 'Private', icon: Lock, text: 'Only you can see it.' },
  family: { label: 'Family room', icon: Users, text: 'Members of your family room can see it.' },
  link: { label: 'Anyone with the link', icon: LinkIcon, text: 'Anyone with the link can view it (read-only). Needs an account.' },
};

function EditPlaylistModal({ playlist, open, onClose }) {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ name: playlist.name, description: playlist.description, visibility: playlist.visibility, collaborative: playlist.collaborative });
  const save = (e) => {
    e.preventDefault();
    dispatch(libraryActions.updatePlaylist({ id: playlist.id, changes: form }));
    dispatch(showToast('Playlist updated', 'success'));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Edit playlist">
      <form className="sk-form" onSubmit={save}>
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="pl-name">
            Name
          </label>
          <input id="pl-name" className="sk-input" value={form.name} maxLength={80} required onChange={(e) => setForm({ ...form, name: e.target.value })} data-autofocus />
        </div>
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="pl-desc">
            Description
          </label>
          <textarea id="pl-desc" className="sk-textarea" value={form.description} maxLength={300} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="pl-vis">
            Who can see it
          </label>
          <select id="pl-vis" className="sk-select" value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })}>
            {Object.entries(VISIBILITY).map(([key, v]) => (
              <option key={key} value={key}>
                {v.label}
              </option>
            ))}
          </select>
          <span className="sk-field__hint">{VISIBILITY[form.visibility].text}</span>
        </div>
        <Switch label="Collaborative" description="Let every family member add and remove songs (family admins always can)." checked={form.collaborative} onChange={(v) => setForm({ ...form, collaborative: v })} />
        <div className="sk-form__actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AddSongs({ playlist }) {
  const dispatch = useDispatch();
  const [query, setQuery] = useState('');
  const results = useMemo(() => (query.trim().length > 1 ? engine.search(query, { limit: 8 }).trackIds : []), [query]);
  const suggestions = useMemo(() => {
    const seed = playlist.trackIds[playlist.trackIds.length - 1];
    return seed ? engine.recommend.similarTracks(seed, 12).filter((id) => !playlist.trackIds.includes(id)).slice(0, 5) : engine.recommend.hiddenGems(5);
  }, [playlist.trackIds]);
  const list = query.trim().length > 1 ? results : suggestions;
  return (
    <Section id="pl-add" title="Add songs" description={query ? undefined : 'Suggestions based on this playlist. Or search the catalogue.'}>
      <div className="sk-field">
        <label className="visually-hidden" htmlFor="pl-add-search">
          Search songs to add
        </label>
        <input id="pl-add-search" className="sk-input" placeholder="Search songs to add" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
      </div>
      {list.length ? (
        <ul className="sk-add-list">
          {catalogue.getTracks(list).map((t) => {
            const has = playlist.trackIds.includes(t.id);
            return (
              <li key={t.id} className="sk-add-list__item">
                <Artwork seed={t.albumId ?? t.movieId ?? t.id} size="xs" rounded="sm" />
                <span className="sk-add-list__text">
                  <span className="sk-truncate">{t.title}</span>
                  <span className="sk-subtle sk-truncate">{catalogue.names(t.artistIds).join(', ')}</span>
                </span>
                <Button size="sm" variant={has ? 'ghost' : 'secondary'} icon={has ? undefined : Plus} disabled={has} onClick={() => dispatch(libraryActions.addTracksToPlaylist({ id: playlist.id, trackIds: [t.id] }))}>
                  {has ? 'Added' : 'Add'}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="sk-muted">No matching songs in the demo catalogue.</p>
      )}
    </Section>
  );
}

function UserPlaylist({ playlist }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const signedIn = useSelector(selectSignedIn);
  // Server-loaded playlists say what this listener may do; local (guest) playlists are fully theirs.
  const isOwner = playlist.isOwner !== false;
  const canEdit = playlist.canEdit !== false;
  const { playList, share } = useTrackActions();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = paletteFor(playlist.id);
  const context = { type: 'user-playlist', id: playlist.id, label: playlist.name };
  const Vis = VISIBILITY[playlist.visibility] ?? VISIBILITY.private;

  const onShare = () => {
    if (playlist.visibility === 'private') {
      dispatch(showToast('This playlist is private. Change “Who can see it” to share it.', 'warning'));
      return;
    }
    if (playlist.visibility === 'link') {
      if (!signedIn) {
        dispatch(showToast('Sign in to share playlists by link.', 'warning'));
        return;
      }
      if (!playlist.shareId) {
        dispatch(showToast('The share link is still being created. Try again in a moment.', 'info'));
        return;
      }
      share(`/shared/${playlist.shareId}`, playlist.name);
      return;
    }
    share(`/playlist/${playlist.id}`, playlist.name);
  };

  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={playlist.id} title={playlist.name} showTitle rounded="lg" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">{isOwner ? 'Your playlist' : 'Shared with your family'}</p>
          <h1 className="sk-hero__title">{playlist.name}</h1>
          {playlist.description && <p className="sk-hero__desc">{playlist.description}</p>}
          <div className="sk-hero__meta">
            <span className="sk-vis">
              <Vis.icon size={14} aria-hidden="true" /> {Vis.label}
            </span>
            {playlist.collaborative && <span>Collaborative</span>}
            <span>
              {playlist.trackIds.length} songs · {formatTotalDuration(totalDuration(playlist.trackIds))}
            </span>
            <span>Updated {relativeTime(playlist.updatedAt)}</span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(playlist.trackIds, 0, context)} disabled={!playlist.trackIds.length}>
              Play
            </Button>
            <Button icon={Shuffle} onClick={() => playList([...playlist.trackIds].sort(() => Math.random() - 0.5), 0, context)} disabled={!playlist.trackIds.length}>
              Shuffle
            </Button>
            {isOwner && (
              <Button variant="ghost" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            <Button variant="ghost" icon={Share2} onClick={onShare}>
              Share
            </Button>
            {isOwner && (
              <Button variant="danger" icon={Trash2} onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )}
          </div>
        </div>
      </header>

      <Section id="pl-tracks" title="Songs">
        {playlist.trackIds.length ? (
          <TrackList
            trackIds={playlist.trackIds}
            context={context}
            label={`${playlist.name} songs`}
            renderActions={(track, i) =>
              canEdit && (
                <span className="sk-reorder">
                  <IconButton icon={ArrowUp} label={`Move ${track.title} up`} size="sm" disabled={i === 0} onClick={() => dispatch(libraryActions.moveTrackInPlaylist({ id: playlist.id, from: i, to: i - 1 }))} />
                  <IconButton icon={ArrowDown} label={`Move ${track.title} down`} size="sm" disabled={i === playlist.trackIds.length - 1} onClick={() => dispatch(libraryActions.moveTrackInPlaylist({ id: playlist.id, from: i, to: i + 1 }))} />
                  <IconButton icon={X} label={`Remove ${track.title} from playlist`} size="sm" onClick={() => dispatch(libraryActions.removeTrackFromPlaylist({ id: playlist.id, trackId: track.id }))} />
                </span>
              )
            }
          />
        ) : (
          <EmptyState title="This playlist is empty">Add songs below, or use “Add to playlist” from any track menu.</EmptyState>
        )}
      </Section>

      {canEdit ? <AddSongs playlist={playlist} /> : <p className="sk-subtle">You can play this playlist. Its owner has not made it collaborative, so only they and family admins can change it.</p>}

      {editing && <EditPlaylistModal playlist={playlist} open={editing} onClose={() => setEditing(false)} />}
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this playlist?"
        description={`“${playlist.name}” will be removed from your library${signedIn ? ' on every device' : ' on this device'}. Songs stay in the catalogue.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                dispatch(libraryActions.deletePlaylist(playlist.id));
                dispatch(showToast(`Deleted “${playlist.name}”`, 'info'));
                navigate('/library');
              }}
            >
              Delete playlist
            </Button>
          </>
        }
      >
        <p className="sk-muted">This cannot be undone.</p>
      </Modal>
    </div>
  );
}

function EditorialPlaylist({ playlist }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { playList, share } = useTrackActions();
  const p = paletteFor(playlist.id);
  const context = { type: 'playlist', id: playlist.id, label: playlist.title };
  const saveCopy = () => {
    const action = libraryActions.createPlaylist({ name: `${playlist.title} (my copy)`, description: playlist.description, trackIds: playlist.trackIds });
    dispatch(action);
    dispatch(showToast('Saved a copy to your library', 'success'));
    navigate(`/playlist/${action.payload.id}`);
  };
  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={playlist.id} title={playlist.title} showTitle rounded="lg" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">SK editorial playlist</p>
          <h1 className="sk-hero__title">{playlist.title}</h1>
          <p className="sk-hero__desc">{playlist.description}</p>
          <div className="sk-hero__meta">
            <span>Curated by {playlist.curator}</span>
            <span>
              {playlist.trackIds.length} songs · {formatTotalDuration(totalDuration(playlist.trackIds))}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(playlist.trackIds, 0, context)}>
              Play
            </Button>
            <Button icon={Shuffle} onClick={() => playList([...playlist.trackIds].sort(() => Math.random() - 0.5), 0, context)}>
              Shuffle
            </Button>
            <Button variant="ghost" icon={Copy} onClick={saveCopy}>
              Save a copy
            </Button>
            <Button variant="ghost" icon={Share2} onClick={() => share(`/playlist/${playlist.id}`, playlist.title)}>
              Share
            </Button>
          </div>
        </div>
      </header>
      <Section id="ed-tracks" title="Songs">
        <TrackList trackIds={playlist.trackIds} context={context} label={`${playlist.title} songs`} />
      </Section>
    </div>
  );
}

export default function PlaylistPage() {
  const { id } = useParams();
  const userPlaylist = useSelector((s) => s.library.playlists.find((p) => p.id === id));
  const editorial = catalogue.getPlaylist(id);
  useDocumentTitle(userPlaylist?.name ?? editorial?.title ?? 'Playlist');
  if (userPlaylist) return <UserPlaylist playlist={userPlaylist} />;
  if (editorial) return <EditorialPlaylist playlist={editorial} />;
  return <NotInCatalogue kind="playlist" />;
}
