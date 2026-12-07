import { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Check, Plus, Users } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Artwork } from '../artwork/Artwork.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { familyActions, selectActingRole } from '../../features/family/familySlice.js';
import { showToast, uiActions } from '../../features/ui/uiSlice.js';
import { catalogue } from '../../services/engine.js';

export function AddToPlaylistModal() {
  const dispatch = useDispatch();
  const request = useSelector((s) => s.ui.addToPlaylist);
  const playlists = useSelector((s) => s.library.playlists);
  const family = useSelector((s) => s.family);
  const role = useSelector(selectActingRole);
  const [name, setName] = useState('');
  const close = useCallback(() => {
    setName('');
    dispatch(uiActions.closeAddToPlaylist());
  }, [dispatch]);

  const trackIds = request?.trackIds ?? [];
  const label = trackIds.length === 1 ? `“${catalogue.getTrack(trackIds[0])?.title}”` : `${trackIds.length} songs`;

  const addTo = (playlist) => {
    dispatch(libraryActions.addTracksToPlaylist({ id: playlist.id, trackIds }));
    dispatch(showToast(`Added ${label} to ${playlist.name}`, 'success'));
    close();
  };

  const addToFamily = (playlist) => {
    for (const trackId of trackIds) {
      dispatch(familyActions.addToShared({ playlistId: playlist.id, trackId, title: catalogue.getTrack(trackId)?.title }));
    }
    dispatch(showToast(`Added ${label} to the family playlist ${playlist.name}`, 'success'));
    close();
  };

  const create = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const action = libraryActions.createPlaylist({ name, trackIds });
    dispatch(action);
    dispatch(showToast(`Created ${action.payload.name} with ${label}`, 'success'));
    close();
  };

  return (
    <Modal open={Boolean(request)} onClose={close} title="Add to playlist" description={`Choose where ${label} should go.`}>
      <form className="sk-atp__create" onSubmit={create}>
        <label className="visually-hidden" htmlFor="sk-new-playlist">
          New playlist name
        </label>
        <input id="sk-new-playlist" className="sk-input" placeholder="New playlist name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} data-autofocus />
        <Button type="submit" variant="primary" icon={Plus} disabled={!name.trim()}>
          Create
        </Button>
      </form>
      <h3 className="sk-atp__heading">Your playlists</h3>
      <ul className="sk-atp__list">
        {playlists.map((p) => {
          const contains = trackIds.length > 0 && trackIds.every((id) => p.trackIds.includes(id));
          return (
            <li key={p.id}>
              <button type="button" className="sk-atp__item" onClick={() => addTo(p)} disabled={contains}>
                <Artwork seed={p.id} size="xs" rounded="sm" />
                <span className="sk-atp__name sk-truncate">{p.name}</span>
                <span className="sk-subtle">{contains ? <Check size={16} aria-label="Already added" /> : `${p.trackIds.length} songs`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {role.canEdit && (
        <>
          <h3 className="sk-atp__heading">
            <Users size={14} aria-hidden="true" /> {family.room.name}
          </h3>
          <ul className="sk-atp__list">
            {family.playlists.map((p) => {
              const contains = trackIds.every((id) => p.trackIds.includes(id));
              return (
                <li key={p.id}>
                  <button type="button" className="sk-atp__item" onClick={() => addToFamily(p)} disabled={contains}>
                    <Artwork seed={p.id} size="xs" rounded="sm" />
                    <span className="sk-atp__name sk-truncate">{p.name}</span>
                    <span className="sk-subtle">{contains ? <Check size={16} aria-label="Already added" /> : 'Family'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}
