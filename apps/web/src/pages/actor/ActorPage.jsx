import { Link, useParams } from 'react-router-dom';
import { Play } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

export default function ActorPage() {
  const { id } = useParams();
  const actor = catalogue.getActor(id);
  const dispatch = useDispatch();
  useDocumentTitle(actor ? `${actor.name} songs` : 'Actor');
  if (!actor) {
    return (
      <div className="sk-page">
        <header className="sk-page-head">
          <h1 className="sk-page-head__title">We couldn’t find that actor</h1>
        </header>
        <EmptyState title="We couldn’t find this actor" action={<Button to="/actors">All heroes & heroines</Button>}>
          The link may be old.
        </EmptyState>
      </div>
    );
  }
  const context = { type: 'actor', id: actor.id, label: `${actor.name}’s film songs` };
  const films = actor.movieIds.map((m) => catalogue.getMovie(m)).filter(Boolean);
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Hero / heroine</p>
        <h1 className="sk-page-head__title">{actor.name}</h1>
        <p className="sk-muted">
          Songs from {films.map((f, i) => (
            <span key={f.id}>
              {i ? ', ' : ''}
              <Link to={`/movie/${f.id}`}>{f.title}</Link>
            </span>
          ))}
          .
        </p>
        <Button icon={Play} onClick={() => dispatch(playerActions.playTracks({ trackIds: actor.trackIds, context }))}>
          Play all
        </Button>
      </header>
      <TrackList trackIds={actor.trackIds} context={context} label={`${actor.name} songs`} />
    </div>
  );
}
