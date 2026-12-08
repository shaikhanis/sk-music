import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bookmark, BookmarkCheck, Clock, Play, SearchX, Sparkles, X } from 'lucide-react';
import { DECADES, GENRES, LANGUAGES, MOODS } from '@sk/shared';
import { CommandBar, POPULAR_SEARCHES } from '../../components/search/CommandBar.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { ArtistCard, MediaCard, MovieCard } from '../../components/media/Cards.jsx';
import { GenreTile, MoodTile } from '../../components/media/CollectionTiles.jsx';
import { Artwork, ArtistPortrait, MoviePoster } from '../../components/artwork/Artwork.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, DemoNotice, EmptyState } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { artSeed } from '../../utils/media.js';
import { parseYouTubeUrl } from '@sk/music-engine/providers/youtube';
import { StreamingResults } from './StreamingResults.jsx';
import { AppleResults } from './AppleResults.jsx';
import { FreeResults } from '../../components/discover/FreeMusic.jsx';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'songs', label: 'Songs' },
  { id: 'artists', label: 'Singers & people' },
  { id: 'movies', label: 'Movies' },
  { id: 'albums', label: 'Albums' },
  { id: 'playlists', label: 'Playlists' },
];

function TopResult({ top, onPlay }) {
  if (!top) return null;
  if (top.type === 'track') {
    const t = catalogue.getTrack(top.id);
    return (
      <div className="sk-top-result">
        <Artwork seed={artSeed(t)} size="md" rounded="md" />
        <div className="sk-top-result__body">
          <p className="sk-eyebrow">Top result · Song</p>
          <h2 className="sk-top-result__title">{t.title}</h2>
          <p className="sk-muted">
            {catalogue.names(t.artistIds).join(', ')}
            {t.movieId ? ` · ${catalogue.getMovie(t.movieId).title}` : ''}
            {t.year ? ` · ${t.year}` : ''}
          </p>
          <Button variant="primary" icon={Play} onClick={onPlay}>
            Play
          </Button>
        </div>
      </div>
    );
  }
  const entity = { artist: catalogue.getArtist, movie: catalogue.getMovie, album: catalogue.getAlbum, playlist: catalogue.getPlaylist }[top.type]?.(top.id);
  if (!entity) return null;
  const name = entity.name ?? entity.title;
  return (
    <Link to={`/${top.type}/${top.id}`} className="sk-top-result">
      {top.type === 'artist' && <ArtistPortrait id={entity.id} name={entity.name} />}
      {top.type === 'movie' && <MoviePoster movie={entity} />}
      {(top.type === 'album' || top.type === 'playlist') && <Artwork seed={entity.id} />}
      <div className="sk-top-result__body">
        <p className="sk-eyebrow">Top result · {top.type === 'artist' ? 'Artist' : top.type[0].toUpperCase() + top.type.slice(1)}</p>
        <h2 className="sk-top-result__title">{name}</h2>
        <p className="sk-muted">
          {top.type === 'artist' && `${entity.trackIds.length || entity.composedTrackIds.length} songs in the catalogue`}
          {top.type === 'movie' && `${entity.year} · Music by ${catalogue.names(entity.composerIds).join(', ')}`}
          {top.type === 'album' && `${entity.year} · ${entity.trackIds.length} songs`}
          {top.type === 'playlist' && entity.description}
        </p>
      </div>
    </Link>
  );
}

function SearchHome() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { recentSearches, savedSearches } = useSelector((s) => s.library);
  const go = (q) => {
    dispatch(libraryActions.addRecentSearch(q));
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };
  return (
    <>
      {recentSearches.length > 0 && (
        <Section id="recent" title="Recent searches" headingLevel={2}>
          <div className="sk-chip-row">
            {recentSearches.map((q) => (
              <Chip key={q} icon={Clock} onClick={() => go(q)}>
                {q}
              </Chip>
            ))}
            <Button size="sm" variant="ghost" icon={X} onClick={() => dispatch(libraryActions.clearRecentSearches())}>
              Clear
            </Button>
          </div>
        </Section>
      )}
      {savedSearches.length > 0 && (
        <Section id="saved" title="Saved searches">
          <div className="sk-chip-row">
            {savedSearches.map((s) => (
              <Chip key={s.id} icon={BookmarkCheck} onClick={() => go(s.query)}>
                {s.query}
              </Chip>
            ))}
          </div>
        </Section>
      )}
      <Section id="popular" title="Popular searches" description="Try how SK understands natural queries.">
        <div className="sk-chip-row">
          {[...POPULAR_SEARCHES, 'Romantic songs from the 2000s', 'Best Hindi songs from 1990', 'Gulzar'].map((q) => (
            <Chip key={q} icon={Sparkles} onClick={() => go(q)}>
              {q}
            </Chip>
          ))}
        </div>
      </Section>
      <Section id="browse-moods" title="Browse by mood">
        <div className="sk-moods">
          {MOODS.slice(0, 8).map((m) => (
            <MoodTile key={m.id} mood={m} />
          ))}
        </div>
      </Section>
      <Section id="browse-genres" title="Browse by genre">
        <div className="sk-genres">
          {GENRES.map((g, i) => (
            <GenreTile key={g.id} genre={g} index={i} />
          ))}
        </div>
      </Section>
    </>
  );
}

function Results({ query }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { playList } = useTrackActions();
  const saved = useSelector((s) => s.library.savedSearches.some((x) => x.query.toLowerCase() === query.toLowerCase()));
  const [category, setCategory] = useState('all');
  const [language, setLanguage] = useState('');
  const [decade, setDecade] = useState('');
  const result = useMemo(() => engine.search(query, { limit: 80 }), [query]);

  const trackIds = result.trackIds.filter((id) => {
    const t = catalogue.getTrack(id);
    if (language && (language === 'international' ? t.region !== 'global' : t.language !== language)) return false;
    if (decade && t.decade !== decade) return false;
    return true;
  });
  const context = { type: 'search', id: query, label: `Search: ${query}` };
  const show = (c) => category === 'all' || category === c;
  const counts = { songs: trackIds.length, artists: result.artistIds.length, movies: result.movieIds.length, albums: result.albumIds.length, playlists: result.playlistIds.length };

  if (result.total === 0) {
    return (
      <>
      <EmptyState icon={SearchX} title={`No results for “${query}” in the SK catalogue`} action={<Button to="/explore">Explore instead</Button>}>
        The SK catalogue is a curated set, so many songs are not here yet. Check the spelling, or try a singer, film, decade or mood.
        {result.didYouMean.length > 0 && (
          <span className="sk-dym">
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
          </span>
        )}
      </EmptyState>
      <AppleResults query={query} showAll />
      <FreeResults query={query} />
      <StreamingResults query={query} autoRun />
      </>
    );
  }

  return (
    <>
      <div className="sk-search-toolbar">
        <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Result type">
          {CATEGORIES.map((c) => (
            <Chip key={c.id} selected={category === c.id} onClick={() => setCategory(c.id)}>
              {c.label}
              {c.id !== 'all' ? ` · ${counts[c.id]}` : ''}
            </Chip>
          ))}
        </div>
        <div className="sk-search-filters">
          <label className="visually-hidden" htmlFor="filter-lang">
            Filter songs by language
          </label>
          <select id="filter-lang" className="sk-select sk-select--sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">Any language</option>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <label className="visually-hidden" htmlFor="filter-decade">
            Filter songs by decade
          </label>
          <select id="filter-decade" className="sk-select sk-select--sm" value={decade} onChange={(e) => setDecade(e.target.value)}>
            <option value="">Any decade</option>
            {DECADES.map((d) => (
              <option key={d.id} value={d.id}>
                {d.short}
              </option>
            ))}
          </select>
          <Button size="sm" variant={saved ? 'secondary' : 'ghost'} icon={saved ? BookmarkCheck : Bookmark} onClick={() => dispatch(libraryActions.toggleSavedSearch(query))} aria-pressed={saved}>
            {saved ? 'Saved' : 'Save search'}
          </Button>
        </div>
      </div>

      {(result.notes.length > 0 || result.parsed.structured) && (
        <p className="sk-understood" aria-live="polite">
          <Sparkles size={14} aria-hidden="true" /> SK understood:{' '}
          {[
            ...catalogue.names(result.parsed.artistIds),
            result.parsed.movieId && `film ${catalogue.getMovie(result.parsed.movieId).title}`,
            result.parsed.filters.mood && `mood ${result.parsed.filters.mood}`,
            result.parsed.filters.language && `language ${result.parsed.filters.language}`,
            result.parsed.filters.genre && `genre ${result.parsed.filters.genre}`,
            result.parsed.filters.decade && `the ${result.parsed.filters.decade}`,
            result.parsed.filters.yearFrom && result.parsed.filters.yearFrom === result.parsed.filters.yearTo && `year ${result.parsed.filters.yearFrom}`,
            result.parsed.filters.yearTo && !result.parsed.filters.yearFrom && 'classic era (before 1990)',
            result.parsed.filters.yearFrom && !result.parsed.filters.yearTo && 'recent releases',
          ]
            .filter(Boolean)
            .join(' · ') || 'keywords'}
          {result.notes.map((n) => (
            <span key={n} className="sk-understood__note">
              {n}
            </span>
          ))}
        </p>
      )}

      {category === 'all' && (
        <div className="sk-search-top">
          <TopResult top={result.top} onPlay={() => playList(trackIds.length ? trackIds : result.trackIds, 0, context)} />
          {result.collections.length > 0 && (
            <div className="sk-search-collections">
              <p className="sk-eyebrow">Collections</p>
              <ul className="sk-pill-list">
                {result.collections.map((c) => (
                  <li key={`${c.kind}-${c.id}`}>
                    <Link to={`/explore/${c.kind}/${c.id}`}>{c.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {show('songs') && trackIds.length > 0 && (
        <Section id="res-songs" title="Songs" description={language || decade ? 'Filtered by your language/decade choice.' : undefined}>
          <TrackList trackIds={category === 'all' ? trackIds.slice(0, 8) : trackIds} context={context} label="Song results" />
          {category === 'all' && trackIds.length > 8 && (
            <Button size="sm" variant="ghost" onClick={() => setCategory('songs')}>
              Show all {trackIds.length} songs
            </Button>
          )}
        </Section>
      )}
      {show('songs') && trackIds.length === 0 && (language || decade) && <EmptyState title="No songs match these filters">Clear the language or decade filter to see all matches.</EmptyState>}
      {show('artists') && result.artistIds.length > 0 && (
        <Section id="res-artists" title="Singers & people">
          <div className="sk-grid-cards sk-grid-cards--artists">
            {catalogue.getArtists(result.artistIds).map((a) => (
              <ArtistCard key={a.id} artist={a} subtitle={a.trackIds.length ? `${a.trackIds.length} songs` : a.composedTrackIds.length ? 'Composer' : 'Lyricist'} />
            ))}
          </div>
        </Section>
      )}
      {show('movies') && result.movieIds.length > 0 && (
        <Section id="res-movies" title="Movies">
          <div className="sk-grid-cards">
            {catalogue.getMovies(result.movieIds).map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </div>
        </Section>
      )}
      {show('albums') && result.albumIds.length > 0 && (
        <Section id="res-albums" title="Albums">
          <div className="sk-grid-cards">
            {result.albumIds.map((id) => {
              const a = catalogue.getAlbum(id);
              return <MediaCard key={id} to={`/album/${id}`} seed={id} src={a.artwork ?? null} title={a.title} subtitle={`${a.year} · ${catalogue.names(a.artistIds).join(', ')}`} trackIds={a.trackIds} context={{ type: 'album', id, label: a.title }} />;
            })}
          </div>
        </Section>
      )}
      {show('playlists') && result.playlistIds.length > 0 && (
        <Section id="res-playlists" title="Playlists">
          <div className="sk-grid-cards">
            {result.playlistIds.map((id) => {
              const p = catalogue.getPlaylist(id);
              return <MediaCard key={id} to={`/playlist/${id}`} seed={id} title={p.title} subtitle={p.description} trackIds={p.trackIds} context={{ type: 'playlist', id, label: p.title }} showArtTitle />;
            })}
          </div>
        </Section>
      )}
      {category !== 'all' && counts[category] === 0 && <EmptyState title={`No ${CATEGORIES.find((c) => c.id === category).label.toLowerCase()} for this search`}>Try “All” to see every match.</EmptyState>}
      {(category === 'all' || category === 'songs') && <AppleResults query={query} catalogueTrackIds={result.trackIds} />}
      {(category === 'all' || category === 'songs') && <FreeResults query={query} />}
      {(category === 'all' || category === 'songs') && <StreamingResults query={query} />}
    </>
  );
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim().slice(0, 200);
  const isLink = Boolean(parseYouTubeUrl(query));
  useDocumentTitle(query ? `“${query.slice(0, 60)}”` : 'Search');
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <h1 className="sk-page-head__title">{query ? `Results for “${query}”` : 'Search'}</h1>
        <div className="sk-search-mobile">
          <CommandBar />
        </div>
        <DemoNotice compact>Results come first from the SK catalogue ({catalogue.stats().tracks} songs). For any other song, new or old, use “Search YouTube” below the results: it finds official uploads only. A pasted YouTube link also plays.</DemoNotice>
      </header>
      {isLink ? <StreamingResults key={query} query={query} /> : query ? <Results key={query} query={query} /> : <SearchHome />}
    </div>
  );
}
