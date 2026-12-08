import { Link } from 'react-router-dom';
import { MediaCard } from '../../components/media/Cards.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

/** Heroes and heroines: songs picturised on them, from the films in the SK catalogue. */
export default function ActorsPage() {
  useDocumentTitle('Heroes & Heroines');
  const actors = catalogue.allActors();
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Heroes & Heroines</p>
        <h1 className="sk-page-head__title">Songs by the stars on screen</h1>
        <p className="sk-muted">
          The songs from each actor’s films in the SK catalogue. For their singers, see <Link to="/artists">Singers</Link>.
        </p>
      </header>
      {actors.length ? (
        <div className="sk-grid-cards">
          {actors.map((a) => (
            <MediaCard
              key={a.id}
              to={`/actor/${a.id}`}
              seed={a.id}
              title={a.name}
              subtitle={`${a.trackIds.length} song${a.trackIds.length === 1 ? '' : 's'} · ${a.movieIds.length} film${a.movieIds.length === 1 ? '' : 's'}`}
              trackIds={a.trackIds}
              context={{ type: 'actor', id: a.id, label: `${a.name}’s film songs` }}
              showArtTitle
            />
          ))}
        </div>
      ) : (
        <EmptyState title="No film cast in the catalogue yet">Film songs appear here once their cast is known.</EmptyState>
      )}
    </div>
  );
}
