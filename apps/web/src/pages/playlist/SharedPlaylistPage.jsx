import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useParams } from 'react-router-dom';
import { Link2Off, Play } from 'lucide-react';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, PageLoader } from '../../components/ui/Primitives.jsx';
import { streamsActions } from '../../features/streams/streamsSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { catalogue } from '../../services/engine.js';

const SHARE_ID = /^[A-Za-z0-9_-]{16,64}$/;

/** A playlist someone shared by link: read-only, no account needed. */
export default function SharedPlaylistPage() {
  const { shareId } = useParams();
  const dispatch = useDispatch();
  const { playList } = useTrackActions();
  const valid = SHARE_ID.test(shareId ?? '');
  const [state, setState] = useState({ status: valid ? 'loading' : 'error', message: 'This share link is not valid.' });
  useDocumentTitle(state.playlist?.title ?? 'Shared playlist');

  useEffect(() => {
    if (!valid) return undefined;
    let live = true;
    api(`/playlists/shared/${shareId}`, { token: null, noRetry: true })
      .then((p) => {
        if (!live) return;
        catalogue.registerExternalTracks(p.tracks ?? []);
        const external = (p.tracks ?? []).filter((t) => catalogue.getTrack(t.id));
        if (external.length) dispatch(streamsActions.addTracks(external));
        setState({ status: 'ready', playlist: { ...p, trackIds: p.trackIds.filter((id) => catalogue.getTrack(id)) } });
      })
      .catch((err) => live && setState({ status: 'error', message: err.message }));
    return () => {
      live = false;
    };
  }, [shareId, valid, dispatch]);

  if (state.status === 'loading') return <PageLoader />;
  if (state.status === 'error') {
    return (
      <div className="sk-page">
        <h1 className="visually-hidden">Shared playlist</h1>
        <EmptyState icon={Link2Off} title="This playlist is not available" action={<Button to="/">Go home</Button>}>
          {state.message}
        </EmptyState>
      </div>
    );
  }
  const { playlist } = state;
  const p = paletteFor(playlist.artworkSeed ?? playlist.id);
  const context = { type: 'shared-playlist', id: playlist.id, label: playlist.title };
  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={playlist.artworkSeed ?? playlist.id} title={playlist.title} showTitle rounded="lg" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">Shared playlist · read-only</p>
          <h1 className="sk-hero__title">{playlist.title}</h1>
          {playlist.description && <p className="sk-hero__desc">{playlist.description}</p>}
          <div className="sk-hero__meta">
            <span>{playlist.trackIds.length} songs</span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(playlist.trackIds, 0, context)} disabled={!playlist.trackIds.length}>
              Play
            </Button>
          </div>
        </div>
      </header>
      <Section id="shared-tracks" title="Songs">
        {playlist.trackIds.length ? <TrackList trackIds={playlist.trackIds} context={context} label={`${playlist.title} songs`} /> : <EmptyState title="This playlist is empty" />}
      </Section>
    </div>
  );
}
