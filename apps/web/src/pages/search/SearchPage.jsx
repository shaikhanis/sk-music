import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { BadgeCheck, Clock, SearchX, X } from 'lucide-react';
import { MOODS } from '@sk/shared';
import { CommandBar } from '../../components/search/CommandBar.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { ArtistCard, MovieCard } from '../../components/media/Cards.jsx';
import { Shelf } from '../../components/discover/Discover.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, EmptyState } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { parseYouTubeUrl } from '@sk/music-engine/providers/youtube';
import { StreamingResults, FreeSongResults } from './StreamingResults.jsx';
import { AppleResults } from './AppleResults.jsx';
import { FreeResults } from '../../components/discover/FreeMusic.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'songs', label: 'Songs' },
  { id: 'artists', label: 'Artists' },
  { id: 'movies', label: 'Movies' },
  { id: 'free', label: 'Free & Ad-free', icon: BadgeCheck },
];

/** Search → Browse all: every way into the music, as tiles. */
const BROWSE = [
  { to: '/new', label: 'New releases', hue: 28 },
  { to: '/free', label: 'Free & Ad-free', hue: 150 },
  { to: '/best-of', label: 'Best of the year', hue: 45 },
  { to: '/made-for-you', label: 'Made for you', hue: 265 },
  { to: '/mood', label: 'Moods', hue: 330 },
  { to: '/music/indian', label: 'Bollywood & India', hue: 15 },
  { to: '/music/regional', label: 'Punjabi & regional', hue: 95 },
  { to: '/music/south', label: 'South hits', hue: 190 },
  { to: '/music/pakistani', label: 'Pakistani', hue: 140 },
  { to: '/music/international', label: 'International', hue: 220 },
  { to: '/movies', label: 'Movies', hue: 355 },
  { to: '/artists', label: 'Singers', hue: 280 },
  { to: '/actors', label: 'Heroes', hue: 5 },
  { to: '/albums', label: 'Albums', hue: 240 },
  { to: '/explore', label: 'Decades & genres', hue: 170 },
];

function ChipRow({ title, items }) {
  return (
    <section className="sk-search-chips" aria-label={title}>
      <h2 className="sk-search-chips__title">{title}</h2>
      <div className="sk-chip-row sk-chip-row--scroll">
        {items.map((item) => (
          <Chip key={item.to} as={Link} to={item.to}>
            {item.label}
          </Chip>
        ))}
      </div>
    </section>
  );
}

function SearchHome() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const recentSearches = useSelector((s) => s.library.recentSearches);
  const chips = useMemo(
    () => ({
      moods: MOODS.slice(0, 10).map((m) => ({ to: `/explore/mood/${m.id}`, label: m.label })),
      singers: catalogue
        .allArtists({ featuredOnly: true })
        .slice(0, 10)
        .map((a) => ({ to: `/artist/${a.id}`, label: a.name })),
      movies: [...catalogue.allMovies()]
        .sort((a, b) => b.trackIds.length - a.trackIds.length || b.year - a.year)
        .slice(0, 10)
        .map((m) => ({ to: `/movie/${m.id}`, label: m.title })),
      heroes: catalogue
        .allActors()
        .slice(0, 10)
        .map((a) => ({ to: `/actor/${a.id}`, label: a.name })),
    }),
    [],
  );
  const go = (q) => {
    dispatch(libraryActions.addRecentSearch(q));
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };
  return (
    <>
      {recentSearches.length > 0 && (
        <section className="sk-search-chips" aria-label="Recent searches">
          <div className="sk-search-chips__head">
            <h2 className="sk-search-chips__title">Recent</h2>
            <Button size="sm" variant="ghost" icon={X} onClick={() => dispatch(libraryActions.clearRecentSearches())}>
              Clear
            </Button>
          </div>
          <div className="sk-chip-row sk-chip-row--scroll">
            {recentSearches.slice(0, 10).map((q) => (
              <Chip key={q} icon={Clock} onClick={() => go(q)}>
                {q}
              </Chip>
            ))}
          </div>
        </section>
      )}
      <ChipRow title="Moods" items={chips.moods} />
      <ChipRow title="Singers" items={chips.singers} />
      <ChipRow title="Movies" items={chips.movies} />
      {chips.heroes.length > 0 && <ChipRow title="Heroes" items={chips.heroes} />}
      <section id="browse" className="sk-browse" aria-labelledby="browse-title">
        <h2 id="browse-title" className="sk-browse__title">
          Browse all
        </h2>
        <ul className="sk-browse__grid">
          {BROWSE.map((b) => (
            <li key={b.to}>
              <Link to={b.to} className="sk-browse__tile" style={{ '--sk-tile-hue': b.hue }}>
                {b.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Results({ query }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [moreSongs, setMoreSongs] = useState(false);
  const result = useMemo(() => engine.search(query, { limit: 80 }), [query]);
  const context = { type: 'search', id: query, label: query };
  const show = (f) => filter === 'all' || filter === f;
  const nothingHere = result.total === 0;

  return (
    <>
      <div className="sk-chip-row sk-chip-row--scroll sk-search-filters" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <Chip key={f.id} selected={filter === f.id} icon={f.icon} onClick={() => setFilter(f.id)}>
            {f.label}
          </Chip>
        ))}
      </div>

      {filter === 'free' ? (
        <>
          <FreeSongResults query={query} />
          <FreeResults query={query} />
        </>
      ) : (
        <>
          {nothingHere && filter === 'all' && result.didYouMean.length > 0 && (
            <p className="sk-dym">
              Did you mean{' '}
              {result.didYouMean.map((s, i) => (
                <span key={s}>
                  {i > 0 && ', '}
                  <button type="button" className="sk-dym__btn" onClick={() => navigate(`/search?q=${encodeURIComponent(s)}`)}>
                    {s}
                  </button>
                </span>
              ))}
              ?
            </p>
          )}

          {show('songs') && result.trackIds.length > 0 && (
            <Shelf id="res-songs" title="Songs">
              <TrackList trackIds={moreSongs ? result.trackIds : result.trackIds.slice(0, 6)} context={context} label="Song results" numbered={false} showSource={false} />
              {!moreSongs && result.trackIds.length > 6 && (
                <Button size="sm" variant="ghost" onClick={() => setMoreSongs(true)}>
                  Show more
                </Button>
              )}
            </Shelf>
          )}
          {show('songs') && <AppleResults query={query} catalogueTrackIds={result.trackIds} part="songs" />}

          {show('artists') && result.artistIds.length > 0 && (
            <Shelf id="res-artists" title="Artists">
              <Carousel label="Artists" itemWidth="var(--sk-card-w-artist, 132px)">
                {catalogue.getArtists(result.artistIds).map((a) => (
                  <ArtistCard key={a.id} artist={a} subtitle={a.kind === 'composer' ? 'Composer' : 'Artist'} />
                ))}
              </Carousel>
            </Shelf>
          )}
          {show('artists') && <AppleResults query={query} part="artists" hasOwn={result.artistIds.length > 0} />}

          {show('movies') && result.movieIds.length > 0 && (
            <Shelf id="res-movies" title="Movies">
              <Carousel label="Movies" itemWidth="var(--sk-card-w-poster, 140px)">
                {catalogue.getMovies(result.movieIds).map((m) => (
                  <MovieCard key={m.id} movie={m} />
                ))}
              </Carousel>
            </Shelf>
          )}
          {show('movies') && <AppleResults query={query} part="albums" />}

          {filter === 'all' && <FreeResults query={query} />}
          {(filter === 'all' || filter === 'songs') && <StreamingResults query={query} autoRun={nothingHere} />}
          {nothingHere && filter !== 'all' && (
            <EmptyState icon={SearchX} title="Nothing here for this search">
              Try “All”, or check the spelling.
            </EmptyState>
          )}
        </>
      )}
    </>
  );
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim().slice(0, 200);
  const isLink = Boolean(parseYouTubeUrl(query));
  useDocumentTitle(query ? `“${query.slice(0, 60)}”` : 'Search');
  return (
    <div className="sk-page sk-search">
      <header className="sk-page-head sk-search__head">
        <h1 className="sk-page-head__title">{query ? `Results for “${query}”` : 'Search'}</h1>
        <div className="sk-search__field">
          <CommandBar />
        </div>
      </header>
      {isLink ? <StreamingResults key={query} query={query} /> : query ? <Results key={query} query={query} /> : <SearchHome />}
    </div>
  );
}
