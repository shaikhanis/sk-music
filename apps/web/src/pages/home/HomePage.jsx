import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Gem, Mic, Play, Sparkles } from 'lucide-react';
import { DECADES, GENRES, LANGUAGES, MOODS, MOODS_BY_ID } from '@sk/shared';
import { Artwork, PlaylistCover } from '../../components/artwork/Artwork.jsx';
import { DiscoverShelf } from '../../components/discover/Discover.jsx';
import { ArtistCard, CardPlayButton, MediaCard, MovieCard } from '../../components/media/Cards.jsx';
import { DecadeTile, GenreTile, LanguageTile, MoodTile, MOOD_ICONS } from '../../components/media/CollectionTiles.jsx';
import { ArtistLinks } from '../../components/media/ArtistLinks.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, DemoBadge, EmptyState } from '../../components/ui/Primitives.jsx';
import { CommandBar } from '../../components/search/CommandBar.jsx';
import { useAssistant } from '../../features/assistant/useAssistant.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue, engine } from '../../services/engine.js';
import { artSeed, greeting, relativeTime, trackArtwork } from '../../utils/media.js';

const HERO_PROMPTS = ['Play something peaceful', 'Atif Aslam latest songs', 'Coke Studio Pakistan', '90s Bollywood hits'];
const REGIONS = [
  { to: '/music/indian', title: 'Indian', sub: 'Bollywood and classics' },
  { to: '/music/pakistani', title: 'Pakistani', sub: 'Coke Studio, pop, sufi' },
  { to: '/music/regional', title: 'Regional', sub: 'Punjabi, Tamil, Telugu, more' },
  { to: '/music/international', title: 'International', sub: 'Pop, rock, hip-hop' },
];
const QUICK_MOODS = ['romantic', 'happy', 'relax', 'party', 'focus', 'sad', 'travel'];

function Hero() {
  const dispatch = useDispatch();
  const { displayName, currentMood } = useSelector((s) => s.settings);
  const { run } = useAssistant();
  const ask = (prompt) => {
    run(prompt);
    dispatch(uiActions.setAssistantOpen(true));
  };
  return (
    <section className="sk-home-welcome" aria-labelledby="home-hero-title">
      <div className="sk-home-welcome__copy">
        <h1 id="home-hero-title" className="sk-home-welcome__title">
          {greeting()}, {displayName}
        </h1>
        <p className="sk-home-welcome__sub">What would you like to hear? Ask SK in English, Hindi or Hinglish.</p>
        <div className="sk-home-hero__cta">
          <Button variant="primary" icon={Mic} onClick={() => dispatch(uiActions.setAssistantOpen(true))}>
            Talk to SK
          </Button>
          <div className="sk-home-hero__search">
            <CommandBar />
          </div>
        </div>
        <div className="sk-chip-row sk-home-hero__prompts" aria-label="Try asking">
          {HERO_PROMPTS.map((p) => (
            <Chip key={p} icon={Sparkles} onClick={() => ask(p)}>
              {p}
            </Chip>
          ))}
        </div>
        <div className="sk-home-hero__mood" role="group" aria-label="Your mood right now">
          <span className="sk-home-hero__mood-label">I’m feeling</span>
          <div className="sk-chip-row sk-chip-row--scroll">
            {QUICK_MOODS.map((id) => {
              const mood = MOODS_BY_ID[id];
              return (
                <Chip key={id} icon={MOOD_ICONS[mood.icon]} selected={currentMood === id} onClick={() => dispatch(settingsActions.updateSettings({ currentMood: id }))}>
                  {mood.label}
                </Chip>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function ContinueListening() {
  const history = useSelector((s) => s.library.history);
  const { playList } = useTrackActions();
  const items = useMemo(() => {
    const seen = new Set();
    return history.filter((h) => (seen.has(h.trackId) ? false : seen.add(h.trackId))).slice(0, 8);
  }, [history]);
  return (
    <Section id="continue" eyebrow="Pick up where you left off" title="Continue Listening" action="History" actionTo="/library/history" tone="continue">
      {items.length ? (
        <Carousel label="Continue listening" itemWidth="min(300px, 78vw)">
          {items.map(({ trackId, at }) => {
            const track = catalogue.getTrack(trackId);
            if (!track) return null;
            return (
              <article key={trackId} className="sk-resume-card">
                <Artwork seed={artSeed(track)} src={trackArtwork(track)} size="sm" rounded="sm" />
                <div className="sk-resume-card__text">
                  <h3 className="sk-resume-card__title sk-truncate">{track.title}</h3>
                  <p className="sk-resume-card__sub sk-truncate">
                    <ArtistLinks ids={track.artistIds} max={2} />
                  </p>
                  <p className="sk-resume-card__time">{relativeTime(at)}</p>
                </div>
                <button
                  type="button"
                  className="sk-resume-card__play"
                  aria-label={`Play ${track.title}`}
                  onClick={() => playList([track.id, ...engine.recommend.similarTracks(track.id, 12)], 0, { type: 'resume', id: track.id, label: 'Continue listening' })}
                >
                  <Play size={18} fill="currentColor" />
                </button>
              </article>
            );
          })}
        </Carousel>
      ) : (
        <EmptyState title="Nothing here yet">Songs you play appear here so you can jump back in. History can be turned off in Settings → Privacy.</EmptyState>
      )}
    </Section>
  );
}

function MoodRow() {
  const currentMood = useSelector((s) => s.settings.currentMood);
  const mood = MOODS_BY_ID[currentMood] ?? MOODS_BY_ID.romantic;
  const trackIds = useMemo(() => engine.recommend.moodMix({ mood: mood.id, minutes: 40 }).trackIds, [mood.id]);
  return (
    <Section id="mood-now" eyebrow="Your mood right now" title={`Feeling ${mood.label.toLowerCase()}`} description={mood.hint} action="Open Mood Engine" actionTo="/mood" tone="mood">
      <Carousel label={`${mood.label} picks`}>
        {trackIds.slice(0, 12).map((id) => {
          const t = catalogue.getTrack(id);
          return <MediaCard key={id} to={t.movieId ? `/movie/${t.movieId}` : t.albumId ? `/album/${t.albumId}` : `/artist/${t.artistIds[0]}`} seed={artSeed(t)} src={trackArtwork(t)} title={t.title} subtitle={catalogue.names(t.artistIds).join(', ')} trackIds={[id, ...trackIds.filter((x) => x !== id)]} context={{ type: 'mood-track', id, label: `${mood.label} mood` }} />;
        })}
      </Carousel>
    </Section>
  );
}

function MadeForYou() {
  const { likedTrackIds, history, followedArtistIds } = useSelector((s) => s.library);
  const { preferredLanguages, personalised } = useSelector((s) => s.settings);
  const mixes = useMemo(
    () =>
      engine.recommend.madeForYou(
        personalised ? { likedIds: likedTrackIds, historyIds: history.map((h) => h.trackId), followedArtistIds, preferredLanguages } : {},
      ),
    [likedTrackIds, history, followedArtistIds, preferredLanguages, personalised],
  );
  return (
    <Section id="made-for-you" eyebrow={personalised ? 'Algorithmic · from your likes, follows and listening' : 'Algorithmic · personalisation is off, showing general mixes'} title="Made For You" action="See all" actionTo="/made-for-you" tone="made">
      <Carousel label="Made for you" itemWidth="var(--sk-card-w-lg, 200px)">
        {mixes.map((mix) => (
          <MediaCard key={mix.id} to={`/mix/${mix.id}`} seed={mix.seed} cover={<PlaylistCover seed={mix.seed} trackIds={mix.trackIds} artworkOf={trackArtwork} />} title={mix.title} subtitle={mix.subtitle} trackIds={mix.trackIds} context={{ type: 'mix', id: mix.id, label: mix.title }} badge="Mix" />
        ))}
      </Carousel>
    </Section>
  );
}

function Trending() {
  const { playList } = useTrackActions();
  const top = useMemo(() => [...catalogue.allTracks()].sort((a, b) => b.popularity - a.popularity).slice(0, 10), []);
  const ids = top.map((t) => t.id);
  return (
    <Section id="trending" eyebrow="Most played in the SK demo" title="Trending Now" tone="trending">
      <p className="sk-section-note">
        <DemoBadge>Sample ranking</DemoBadge> Ranked by an internal demo popularity score, not live chart data.
      </p>
      <ol className="sk-trending">
        {top.map((t, i) => (
          <li key={t.id} className="sk-trending__item">
            <span className="sk-trending__rank" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <button type="button" className="sk-trending__art" onClick={() => playList(ids, i, { type: 'trending', id: 'home', label: 'Trending Now' })} aria-label={`Play ${t.title}`}>
              <Artwork seed={artSeed(t)} src={trackArtwork(t)} size="sm" rounded="sm" />
              <Play size={18} fill="currentColor" className="sk-trending__play" aria-hidden="true" />
            </button>
            <div className="sk-trending__text">
              <span className="sk-trending__title sk-truncate">{t.title}</span>
              <span className="sk-trending__sub sk-truncate">
                <ArtistLinks ids={t.artistIds} max={2} />
              </span>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function LatestReleases() {
  const latest = useMemo(() => catalogue.allTracks().filter((t) => t.year >= 2020).sort((a, b) => b.year - a.year || b.popularity - a.popularity).slice(0, 12), []);
  const ids = latest.map((t) => t.id);
  return (
    <Section id="latest" eyebrow="Newest by release year in the catalogue" title="Latest Releases" tone="latest" action="See 2020s" actionTo="/explore/decade/2020s">
      <Carousel label="Latest releases">
        {latest.map((t) => (
          <MediaCard
            key={t.id}
            to={t.movieId ? `/movie/${t.movieId}` : t.albumId ? `/album/${t.albumId}` : `/artist/${t.artistIds[0]}`}
            seed={artSeed(t)}
            src={trackArtwork(t)}
            title={t.title}
            subtitle={`${catalogue.names(t.artistIds).join(', ')}`}
            badge={String(t.year)}
            trackIds={[t.id, ...ids.filter((x) => x !== t.id)]}
            context={{ type: 'latest', id: t.id, label: 'Latest releases' }}
          />
        ))}
      </Carousel>
    </Section>
  );
}

function SingerUniverse() {
  const artists = catalogue.allArtists({ featuredOnly: true });
  return (
    <Section id="singers" eyebrow="Voices old and new" title="Singer Universe" action="All singers" actionTo="/artists" tone="singers">
      <Carousel label="Singer universe" itemWidth="var(--sk-card-w-artist, 150px)">
        {artists.map((a) => (
          <ArtistCard key={a.id} artist={a} subtitle={a.kind === 'composer' ? 'Composer' : a.kind === 'band' ? 'Band' : `${a.trackIds.length} songs`} />
        ))}
      </Carousel>
    </Section>
  );
}

function MovieMusic() {
  const movies = useMemo(() => [...catalogue.allMovies()].filter((m) => m.trackIds.length >= 2).sort((a, b) => b.trackIds.length - a.trackIds.length || b.year - a.year).slice(0, 16), []);
  return (
    <Section id="movies" eyebrow="Soundtracks that shaped memories" title="Movie Music" action="Movie Universe" actionTo="/movies" tone="movies">
      <Carousel label="Movie music" itemWidth="var(--sk-card-w-poster, 160px)">
        {movies.map((m) => (
          <MovieCard key={m.id} movie={m} subtitle={`${m.year} · ${catalogue.names(m.composerIds).slice(0, 2).join(', ')}`} />
        ))}
      </Carousel>
    </Section>
  );
}

function HiddenGems() {
  const { playList } = useTrackActions();
  const gems = useMemo(() => engine.recommend.hiddenGems(6), []);
  return (
    <Section id="gems" eyebrow="Beyond the obvious" title="Hidden Gems" description="Beautiful songs that rarely make the playlists." tone="gems">
      <div className="sk-gems">
        {catalogue.getTracks(gems).map((t, i) => (
          <article key={t.id} className="sk-gem">
            <Gem size={18} className="sk-gem__icon" aria-hidden="true" />
            <h3 className="sk-gem__title">{t.title}</h3>
            <p className="sk-gem__sub">
              <ArtistLinks ids={t.artistIds} max={2} />
              {t.year ? ` · ${t.year}` : ''}
            </p>
            <Button size="sm" variant="secondary" icon={Play} onClick={() => playList(gems, i, { type: 'gems', id: 'home', label: 'Hidden Gems' })}>
              Listen
            </Button>
          </article>
        ))}
      </div>
    </Section>
  );
}

function Recommendations() {
  const liked = useSelector((s) => s.library.likedTrackIds);
  const personalised = useSelector((s) => s.settings.personalised);
  const rows = useMemo(() => (personalised ? engine.recommend.becauseYouLiked(liked, 2) : []), [liked, personalised]);
  return (
    <Section id="sk-recs" eyebrow="Based on what you chose to like" title="SK Recommendations" action="Tune preferences" actionTo="/profile" tone="recs">
      {rows.length ? (
        <div className="sk-recs">
          {rows.map((row) => {
            const seed = catalogue.getTrack(row.seedTrackId);
            return (
              <div key={row.seedTrackId} className="sk-recs__row">
                <div className="sk-recs__head">
                  <p className="sk-subtle">Because you liked</p>
                  <h3 className="sk-recs__seed">{seed.title}</h3>
                  <CardPlayButton trackIds={row.trackIds} context={{ type: 'because', id: seed.id, label: `Because you liked ${seed.title}` }} label={`songs like ${seed.title}`} />
                </div>
                <TrackList trackIds={row.trackIds.slice(0, 5)} context={{ type: 'because', id: seed.id, label: `Because you liked ${seed.title}` }} numbered={false} showSource={false} label={`Because you liked ${seed.title}`} />
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title={personalised ? 'Like a few songs to get recommendations' : 'Personalised recommendations are off'}>
          {personalised ? 'Tap the heart on songs you love and SK will find more like them.' : 'Turn them back on in Settings → Privacy whenever you like.'}
        </EmptyState>
      )}
    </Section>
  );
}

export default function HomePage() {
  useDocumentTitle('Home');
  const flags = useSelector((s) => s.admin.flags);
  return (
    <div className="sk-page sk-home">
      <Hero />
      <ContinueListening />
      <DiscoverShelf shelfId="bollywood-new" eyebrow="New releases · editorial, from Apple’s catalogue" />
      <MadeForYou />
      <MoodRow />
      <Section id="home-regions" eyebrow="India, Pakistan and the world" title="Explore by region" tone="regions">
        <div className="sk-region-tiles">
          {REGIONS.map((r) => (
            <Link key={r.to} to={r.to} className="sk-region-tile">
              <span className="sk-region-tile__title">{r.title}</span>
              <span className="sk-region-tile__sub">{r.sub}</span>
            </Link>
          ))}
        </div>
      </Section>
      <DiscoverShelf shelfId="coke-studio-pakistan" />
      <Trending />
      <LatestReleases />
      <SingerUniverse />
      <MovieMusic />
      <DiscoverShelf shelfId="punjabi-new" />
      <Section id="decades" eyebrow="Travel through time" title="Music By Decade" tone="decades">
        <div className="sk-decades">
          {DECADES.map((d) => (
            <DecadeTile key={d.id} decade={d} />
          ))}
        </div>
      </Section>
      <Section id="moods" eyebrow="How do you feel?" title="Music By Mood" action="Mood Engine" actionTo="/mood" tone="moods">
        <div className="sk-moods">
          {MOODS.map((m) => (
            <MoodTile key={m.id} mood={m} />
          ))}
        </div>
      </Section>
      <Section id="languages" eyebrow="Every language, one universe" title="Music By Language" tone="languages">
        <div className="sk-langs">
          {LANGUAGES.map((l) => (
            <LanguageTile key={l.id} language={l} />
          ))}
        </div>
      </Section>
      <Section id="genres" eyebrow="Find your sound" title="Music By Genre" tone="genres">
        <div className="sk-genres">
          {GENRES.map((g, i) => (
            <GenreTile key={g.id} genre={g} index={i} />
          ))}
        </div>
      </Section>
      {flags.hiddenGems && <HiddenGems />}
      <Recommendations />
      <p className="sk-home__footnote">
        SK Music holds no audio rights of its own. Songs play only from authorised sources: official YouTube uploads, licensed audio, or Apple’s labelled 30-second previews. Song details and cover art come from Apple and artist photos from Wikimedia Commons, credited where shown. <Link className="sk-link" to="/settings">Learn more in Settings</Link>.
      </p>
    </div>
  );
}
