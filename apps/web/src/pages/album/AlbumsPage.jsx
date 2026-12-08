import { useMemo, useState } from 'react';
import { MediaCard, MovieCard } from '../../components/media/Cards.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Tabs } from '../../components/ui/Primitives.jsx';
import { DiscoverShelf } from '../../components/discover/Discover.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

/** Albums and film soundtracks in the SK catalogue, newest first, plus a live shelf of new releases. */
export default function AlbumsPage() {
  useDocumentTitle('Albums');
  const [tab, setTab] = useState('soundtracks');
  const movies = useMemo(() => [...catalogue.allMovies()].sort((a, b) => b.year - a.year), []);
  const albums = useMemo(
    () => catalogue.allAlbums().filter((a) => a.type !== 'soundtrack' && a.trackIds.length).sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
    [],
  );
  const tabs = [
    { id: 'soundtracks', label: 'Film soundtracks', count: movies.length },
    { id: 'albums', label: 'Albums', count: albums.length },
  ];
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Albums</p>
        <h1 className="sk-page-head__title">Albums and soundtracks</h1>
        <p className="sk-muted">Every album and film soundtrack in the SK catalogue. Search finds any other album in Apple’s catalogue.</p>
      </header>
      <Tabs tabs={tabs} value={tab} onChange={setTab} label="Album types" />
      {tab === 'soundtracks' ? (
        <Section id="albums-soundtracks" title="Film soundtracks">
          <div className="sk-grid-cards sk-grid-cards--posters">
            {movies.map((m) => (
              <MovieCard key={m.id} movie={m} subtitle={`${m.year} · ${m.trackIds.length} songs`} />
            ))}
          </div>
        </Section>
      ) : (
        <Section id="albums-albums" title="Albums">
          <div className="sk-grid-cards">
            {albums.map((a) => (
              <MediaCard
                key={a.id}
                to={`/album/${a.id}`}
                seed={a.id}
                src={a.artwork ?? null}
                title={a.title}
                subtitle={[catalogue.names(a.artistIds).slice(0, 2).join(', '), a.year].filter(Boolean).join(' · ')}
                trackIds={a.trackIds}
                context={{ type: 'album', id: a.id, label: a.title }}
              />
            ))}
          </div>
        </Section>
      )}
      <DiscoverShelf shelfId="bollywood-new" eyebrow="New releases · from Apple’s catalogue" />
    </div>
  );
}
