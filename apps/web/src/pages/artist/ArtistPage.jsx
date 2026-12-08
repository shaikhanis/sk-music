import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Check, Play, Plus, Radio, Share2 } from 'lucide-react';
import { decadeOf, LANGUAGES_BY_ID, GENRES_BY_ID } from '@sk/shared';
import { ArtistPortrait, paletteFor } from '../../components/artwork/Artwork.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { ArtistCard, MediaCard, MovieCard } from '../../components/media/Cards.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DemoNotice } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { NotInCatalogue } from '../system/NotFoundPage.jsx';
import { PhotoCredit, WikipediaSource } from '../../components/discover/Credits.jsx';
import { DiscoverNote, SongCarousel } from '../../components/discover/Discover.jsx';
import { discoverErrorText, useDiscover, useInView } from '../../hooks/useDiscover.js';
import { useArtistInfo } from '../../hooks/useArtistInfo.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

const squash = (v = '') => v.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

/** More of this artist's songs from Apple's catalogue, loaded when the section comes into view. */
function MoreFromApple({ artist }) {
  const [ref, seen] = useInView();
  const country = useSelector((s) => s.settings.discoveryCountry ?? 'IN');
  const { status, ids, error } = useDiscover(seen ? `artist-songs:${artist.id}:${country}` : null, () =>
    discoverApi
      .search(artist.name, { country, limit: 40 })
      .then((res) => (res.ok ? { ok: true, data: { songs: res.data.songs.filter((s) => squash(s.artist).includes(squash(artist.name))) } } : res)),
  );
  const own = new Set(artist.trackIds);
  const fresh = ids.filter((id) => !own.has(id));
  return (
    <div ref={ref}>
      <Section id="artist-more" eyebrow="From Apple’s catalogue" title={`More songs by ${artist.name}`}>
        {status === 'ready' &&
          (fresh.length ? (
            <SongCarousel ids={fresh} context={{ type: 'apple-artist-songs', id: artist.id, label: `${artist.name} · Apple catalogue` }} label={`More songs by ${artist.name}`} />
          ) : (
            <p className="sk-subtle">No other songs found.</p>
          ))}
        {status === 'error' && <p className="sk-subtle">{discoverErrorText(error)}</p>}
        {(status === 'loading' || status === 'idle') && <p className="sk-subtle">Loading…</p>}
        {status === 'ready' && fresh.length > 0 && <DiscoverNote />}
      </Section>
    </div>
  );
}

function roleOf(artist) {
  if (artist.kind === 'band') return 'Band';
  const roles = [];
  if (artist.trackIds.length) roles.push('Singer');
  if (artist.composedTrackIds.length) roles.push('Composer');
  if (artist.writtenTrackIds.length) roles.push('Lyricist');
  return roles.join(' · ') || 'Artist';
}

function Timeline({ trackIds }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const t of catalogue.getTracks(trackIds).filter((x) => x.year).sort((a, b) => a.year - b.year)) {
      const d = decadeOf(t.year);
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(t);
    }
    return [...map.entries()];
  }, [trackIds]);
  if (!groups.length) return null;
  return (
    <ol className="sk-timeline">
      {groups.map(([decade, tracks]) => (
        <li key={decade} className="sk-timeline__decade">
          <span className="sk-timeline__label">{decade}</span>
          <ul className="sk-timeline__items">
            {tracks.map((t) => (
              <li key={t.id}>
                <span className="sk-timeline__year">{t.year}</span>
                <span className="sk-truncate">
                  {t.title}
                  {t.movieId && (
                    <>
                      {' · '}
                      <Link className="sk-link sk-subtle" to={`/movie/${t.movieId}`}>
                        {catalogue.getMovie(t.movieId).title}
                      </Link>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export default function ArtistPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const artist = catalogue.getArtist(id);
  const following = useSelector((s) => s.library.followedArtistIds.includes(id));
  const { playList, share } = useTrackActions();
  const { info } = useArtistInfo({ artistId: artist?.id ?? null, name: artist?.name ?? null });
  useDocumentTitle(artist?.name ?? 'Artist');

  const collaborators = useMemo(() => {
    if (!artist) return [];
    const own = new Set([...artist.trackIds, ...artist.composedTrackIds, ...artist.writtenTrackIds]);
    return catalogue
      .getArtists(artist.collaboratorIds)
      .map((c) => ({ artist: c, together: [...c.trackIds, ...c.composedTrackIds, ...c.writtenTrackIds].filter((t) => own.has(t)).length }))
      .filter((c) => c.together > 0);
  }, [artist]);

  if (!artist) return <NotInCatalogue kind="artist" />;

  const p = paletteFor(`artist-${artist.id}`);
  const allTrackIds = [...new Set([...artist.trackIds, ...artist.composedTrackIds, ...artist.writtenTrackIds])];
  const primaryIds = artist.trackIds.length ? artist.trackIds : allTrackIds;
  const movies = catalogue.getMovies(artist.movieIds).sort((a, b) => b.year - a.year);
  const albums = artist.albumIds.map((a) => catalogue.getAlbum(a)).filter((a) => a && a.type !== 'soundtrack');
  const similar = catalogue.getArtists(artist.similarIds);
  const years = artist.years;
  const context = { type: 'artist', id: artist.id, label: artist.name };

  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <ArtistPortrait id={artist.id} name={artist.name} src={info?.image?.url ?? artist.photo ?? null} size="xl" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">{roleOf(artist)}</p>
          <h1 className="sk-hero__title">{artist.name}</h1>
          <div className="sk-hero__meta">
            {artist.origin && <span>{artist.origin}</span>}
            <span>{allTrackIds.length} songs in catalogue</span>
            {movies.length > 0 && <span>{movies.length} films</span>}
            {years.length > 0 && <span>{years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`}</span>}
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(primaryIds, 0, context)}>
              Play
            </Button>
            <Button icon={Radio} onClick={() => playList(engine.recommend.artistRadio(artist.id, 30), 0, { type: 'radio', id: artist.id, label: `${artist.name} radio` })}>
              Artist radio
            </Button>
            <Button variant={following ? 'secondary' : 'ghost'} icon={following ? Check : Plus} aria-pressed={following} onClick={() => dispatch(libraryActions.toggleFollowArtist(artist.id))}>
              {following ? 'Following' : 'Follow'}
            </Button>
            <Button variant="ghost" icon={Share2} onClick={() => share(`/artist/${artist.id}`, artist.name)}>
              Share
            </Button>
          </div>
        </div>
      </header>

      <div className="sk-artist-about">
        <div className="sk-card">
          <h2 className="sk-card__title">About</h2>
          {info?.extract ? (
            <>
              <p>{info.extract}</p>
              <WikipediaSource info={info} />
              <PhotoCredit image={info.image ?? null} />
            </>
          ) : artist.note ? (
            <>
              <p>{artist.note}</p>
              <p className="sk-subtle sk-artist-about__src">SK editorial note.</p>
            </>
          ) : (
            <p className="sk-muted">No biography found for this artist yet.</p>
          )}
        </div>
        <div className="sk-card">
          <h2 className="sk-card__title">Languages & genres</h2>
          <ul className="sk-pill-list">
            {artist.languages.filter(Boolean).map((l) => (
              <li key={l}>
                <Link to={`/explore/language/${l}`}>{LANGUAGES_BY_ID[l]?.label ?? l}</Link>
              </li>
            ))}
            {artist.genres.map((g) => (
              <li key={g}>
                <Link to={`/explore/genre/${g}`}>{GENRES_BY_ID[g]?.label ?? g}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {artist.trackIds.length > 0 && (
        <Section id="artist-popular" title="Popular songs">
          <TrackList trackIds={artist.trackIds.slice(0, 10)} context={context} label={`Popular songs by ${artist.name}`} />
        </Section>
      )}
      {artist.composedTrackIds.length > 0 && (
        <Section id="artist-composed" title="As composer" description="Songs this artist composed or co-composed.">
          <TrackList trackIds={artist.composedTrackIds} context={{ ...context, id: `${artist.id}-composed`, label: `Composed by ${artist.name}` }} label={`Composed by ${artist.name}`} />
        </Section>
      )}
      {artist.writtenTrackIds.length > 0 && (
        <Section id="artist-written" title="As lyricist" description="Songs with words by this artist.">
          <TrackList trackIds={artist.writtenTrackIds} context={{ ...context, id: `${artist.id}-lyrics`, label: `Lyrics by ${artist.name}` }} label={`Lyrics by ${artist.name}`} />
        </Section>
      )}
      {movies.length > 0 && (
        <Section id="artist-movies" title="Movies">
          <Carousel label="Movies" itemWidth="var(--sk-card-w-poster, 160px)">
            {movies.map((m) => (
              <MovieCard key={m.id} movie={m} />
            ))}
          </Carousel>
        </Section>
      )}
      {albums.length > 0 && (
        <Section id="artist-albums" title="Albums">
          <Carousel label="Albums">
            {albums.map((a) => (
              <MediaCard key={a.id} to={`/album/${a.id}`} seed={a.id} src={a.artwork ?? null} title={a.title} subtitle={`${a.year} · ${a.type === 'ep' ? 'EP' : 'Album'}`} trackIds={a.trackIds} context={{ type: 'album', id: a.id, label: a.title }} />
            ))}
          </Carousel>
        </Section>
      )}
      {collaborators.length > 0 && (
        <Section id="artist-collab" title="Collaborations" description="People who share the most credits with this artist.">
          <Carousel label="Collaborators" itemWidth="var(--sk-card-w-artist, 150px)">
            {collaborators.map(({ artist: c, together }) => (
              <ArtistCard key={c.id} artist={c} subtitle={`${together} song${together > 1 ? 's' : ''} together`} />
            ))}
          </Carousel>
        </Section>
      )}
      {similar.length > 0 && (
        <Section id="artist-similar" title="Similar artists">
          <Carousel label="Similar artists" itemWidth="var(--sk-card-w-artist, 150px)">
            {similar.map((s) => (
              <ArtistCard key={s.id} artist={s} />
            ))}
          </Carousel>
        </Section>
      )}
      <MoreFromApple artist={artist} />
      <Section id="artist-timeline" title="Release timeline" description="Songs in the SK catalogue by year.">
        <Timeline trackIds={allTrackIds} />
      </Section>
      <DemoNotice compact>Catalogue coverage is a demo subset. This page does not list every song {artist.name} has released.</DemoNotice>
    </div>
  );
}
