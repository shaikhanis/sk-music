import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { normalize } from '@sk/shared';
import { ArtistCard } from '../../components/media/Cards.jsx';
import { Chip, EmptyState } from '../../components/ui/Primitives.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

const FILTERS = [
  { id: 'all', label: 'All voices' },
  { id: 'india', label: 'Indian' },
  { id: 'global', label: 'International' },
  { id: 'classic', label: 'Golden era' },
  { id: 'composers', label: 'Composers' },
];

const featured = catalogue.allArtists({ featuredOnly: true });

/** Pure filter over the catalogue, kept outside the component so memoisation is trivial. */
function filterArtists(filter, query) {
  const performers = catalogue.allArtists();
  const composers = [...new Set(catalogue.allTracks().flatMap((t) => t.composerIds))].map((id) => catalogue.getArtist(id));
  const base = filter === 'composers' ? composers : performers;
  return base
    .filter((a) => {
      const tracks = catalogue.getTracks(filter === 'composers' ? a.composedTrackIds : a.trackIds);
      if (filter === 'india') return tracks.some((t) => t.region === 'india');
      if (filter === 'global') return tracks.some((t) => t.region === 'global');
      if (filter === 'classic') return a.years.length && a.years[0] < 1980;
      return true;
    })
    .filter((a) => !query || normalize(a.name).includes(normalize(query)))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
}

export default function ArtistsPage() {
  useDocumentTitle('Singer Universe');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');


  const list = useMemo(() => filterArtists(filter, query), [filter, query]);

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Singer Universe</p>
        <h1 className="sk-page-head__title">Every voice, every era</h1>
        <p className="sk-muted">From Lata Mangeshkar and Kishore Kumar to Arijit Singh and Taylor Swift, explore by singer, composer and collaboration.</p>
      </header>

      <Section id="featured-artists" title="Featured voices">
        <div className="sk-grid-cards sk-grid-cards--artists">
          {featured.map((a) => (
            <ArtistCard key={a.id} artist={a} subtitle={a.kind === 'composer' ? 'Composer' : a.kind === 'band' ? 'Band' : a.origin} />
          ))}
        </div>
      </Section>

      <Section id="all-artists" title="Browse all">
        <div className="sk-browse-bar">
          <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Filter artists">
            {FILTERS.map((f) => (
              <Chip key={f.id} selected={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </Chip>
            ))}
          </div>
          <div className="sk-inline-search">
            <Search size={16} aria-hidden="true" />
            <label className="visually-hidden" htmlFor="artist-filter">
              Filter by name
            </label>
            <input id="artist-filter" className="sk-input" placeholder="Filter by name" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} />
          </div>
        </div>
        {list.length ? (
          <ul className="sk-name-grid">
            {list.map((a) => (
              <li key={a.id}>
                <ArtistCard artist={a} subtitle={filter === 'composers' ? `${a.composedTrackIds.length} compositions` : `${a.trackIds.length} songs`} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No artists match">Try a different filter or name.</EmptyState>
        )}
      </Section>
    </div>
  );
}
