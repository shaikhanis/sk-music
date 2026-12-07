import { useParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bookmark, BookmarkCheck, Play, Share2, Shuffle } from 'lucide-react';
import { formatTotalDuration, LANGUAGES_BY_ID } from '@sk/shared';
import { MoviePoster, paletteFor } from '../../components/artwork/Artwork.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { ArtistCard, MovieCard } from '../../components/media/Cards.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DemoNotice } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { totalDuration } from '../../utils/media.js';
import { NotInCatalogue } from '../system/NotFoundPage.jsx';

function PeopleRow({ label, ids }) {
  if (!ids.length) return null;
  return (
    <div className="sk-credits__row">
      <dt>{label}</dt>
      <dd>
        <ul className="sk-pill-list">
          {catalogue.getArtists(ids).map((a) => (
            <li key={a.id}>
              <Link to={`/artist/${a.id}`}>{a.name}</Link>
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

export default function MoviePage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const movie = catalogue.getMovie(id);
  const saved = useSelector((s) => s.library.savedMovieIds.includes(id));
  const { playList, share } = useTrackActions();
  useDocumentTitle(movie ? `${movie.title} (${movie.year})` : 'Movie');
  if (!movie || movie.trackIds.length === 0) return <NotInCatalogue kind="film" />;

  const p = paletteFor(`movie-${movie.id}`);
  const context = { type: 'movie', id: movie.id, label: movie.title };
  const related = catalogue.getMovies(movie.relatedMovieIds);
  const singers = catalogue.getArtists(movie.singerIds);

  return (
    <div className="sk-page">
      <header className="sk-hero sk-hero--movie" style={{ '--sk-hero-a': `hsl(${p.a} 70% 45%)`, '--sk-hero-b': `hsl(${p.b} 70% 35%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <MoviePoster movie={movie} size="xl" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">Film soundtrack</p>
          <h1 className="sk-hero__title">{movie.title}</h1>
          <div className="sk-hero__meta">
            <span>{movie.year}</span>
            <span>{LANGUAGES_BY_ID[movie.language]?.label}</span>
            <span>Directed by {movie.director}</span>
            <span>
              {movie.trackIds.length} songs · {formatTotalDuration(totalDuration(movie.trackIds))}
            </span>
          </div>
          <p className="sk-hero__desc">
            Music by {catalogue.names(movie.composerIds).join(', ')}. Starring {movie.cast.join(', ')}.
          </p>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(movie.trackIds, 0, context)}>
              Play soundtrack
            </Button>
            <Button icon={Shuffle} onClick={() => playList([...movie.trackIds].sort(() => Math.random() - 0.5), 0, context)}>
              Shuffle
            </Button>
            <Button variant="ghost" icon={saved ? BookmarkCheck : Bookmark} aria-pressed={saved} onClick={() => dispatch(libraryActions.toggleSaveMovie(movie.id))}>
              {saved ? 'Saved' : 'Save film'}
            </Button>
            <Button variant="ghost" icon={Share2} onClick={() => share(`/movie/${movie.id}`, movie.title)}>
              Share
            </Button>
          </div>
        </div>
      </header>

      <Section id="movie-songs" title="Soundtrack" description="Songs available in the SK demo catalogue, most popular first.">
        <TrackList trackIds={movie.trackIds} context={context} showSource={false} label={`${movie.title} soundtrack`} />
      </Section>

      <Section id="movie-credits" title="Music credits">
        <dl className="sk-credits">
          <PeopleRow label="Music director" ids={movie.composerIds} />
          <PeopleRow label="Lyrics" ids={movie.lyricistIds} />
          <div className="sk-credits__row">
            <dt>Cast</dt>
            <dd>{movie.cast.join(', ')}</dd>
          </div>
          <div className="sk-credits__row">
            <dt>Director</dt>
            <dd>{movie.director}</dd>
          </div>
        </dl>
      </Section>

      <Section id="movie-singers" title="Singers on this soundtrack">
        <Carousel label="Singers" itemWidth="var(--sk-card-w-artist, 150px)">
          {singers.map((a) => (
            <ArtistCard key={a.id} artist={a} subtitle={`${movie.trackIds.filter((t) => catalogue.getTrack(t).artistIds.includes(a.id)).length} songs here`} />
          ))}
        </Carousel>
      </Section>

      {related.length > 0 && (
        <Section id="movie-related" title="Related films" description="Shared composers, cast, director or era.">
          <Carousel label="Related films" itemWidth="var(--sk-card-w-poster, 160px)">
            {related.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </Carousel>
        </Section>
      )}
      <DemoNotice compact>Only songs in the demo catalogue are listed; the full soundtrack may contain more songs.</DemoNotice>
    </div>
  );
}
