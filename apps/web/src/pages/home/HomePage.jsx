import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronRight, LayoutGrid } from 'lucide-react';
import { MOODS_BY_ID } from '@sk/shared';
import { DiscoverShelf, SHELF_LIMIT, Shelf, ShelfSkeleton, SongCarousel } from '../../components/discover/Discover.jsx';
import { FreeShelf } from '../../components/discover/FreeMusic.jsx';
import { MOOD_ICONS } from '../../components/media/CollectionTiles.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useDiscover, useInView } from '../../hooks/useDiscover.js';
import { catalogue, engine } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

/** Quick-play chips: one tap starts music. */
const QUICK = [
  { id: 'romantic', label: 'Romantic', mood: 'romantic' },
  { id: 'party', label: 'Party', mood: 'party' },
  { id: 'punjabi', label: 'Punjabi', query: 'punjabi songs' },
  { id: 'sad', label: 'Sad', mood: 'sad' },
  { id: 'workout', label: 'Workout', mood: 'workout' },
  { id: 'relax', label: 'Chill', mood: 'relax' },
  { id: '90s', label: '90s', query: '90s hits' },
  { id: 'late-night', label: 'Late night', mood: 'late-night' },
  { id: 'devotional', label: 'Devotional', mood: 'devotional' },
];
const THIS_YEAR = 2026;

function quickTracks(chip) {
  if (chip.mood) return engine.recommend.moodMix({ mood: chip.mood, minutes: 60 }).trackIds;
  return engine.search(chip.query, { limit: 40 }).trackIds;
}

function QuickPlay() {
  const dispatch = useDispatch();
  const { playList } = useTrackActions();
  const play = (chip) => {
    if (chip.mood) dispatch(settingsActions.updateSettings({ currentMood: chip.mood }));
    playList(quickTracks(chip), 0, { type: 'quick', id: chip.id, label: chip.label });
  };
  return (
    <nav className="sk-quick" aria-label="Quick play">
      <ul className="sk-quick__list">
        {QUICK.map((chip) => {
          const Icon = chip.mood ? MOOD_ICONS[MOODS_BY_ID[chip.mood]?.icon] : null;
          return (
            <li key={chip.id}>
              <button type="button" className="sk-quick__chip" onClick={() => play(chip)} aria-label={`Play ${chip.label} songs`}>
                {Icon && <Icon size={16} aria-hidden="true" />}
                {chip.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Only when there is something to continue. */
function ContinueListening() {
  const history = useSelector((s) => s.library.history);
  const ids = useMemo(() => {
    const seen = new Set();
    return history
      .map((h) => h.trackId)
      .filter((id) => (seen.has(id) || !catalogue.getTrack(id) ? false : seen.add(id)))
      .slice(0, SHELF_LIMIT);
  }, [history]);
  if (!ids.length) return null;
  return (
    <Shelf id="home-continue" title="Continue listening" to="/library/history">
      <SongCarousel ids={ids} context={{ type: 'resume', id: 'home', label: 'Continue listening' }} label="Continue listening" />
    </Shelf>
  );
}

function MoodShelf() {
  const currentMood = useSelector((s) => s.settings.currentMood);
  const mood = MOODS_BY_ID[currentMood] ?? MOODS_BY_ID.romantic;
  const ids = useMemo(() => engine.recommend.moodMix({ mood: mood.id, minutes: 40 }).trackIds, [mood.id]);
  return (
    <Shelf id="home-mood" title="Made for your mood" subtitle={`${mood.label} · ${mood.hint}`} to={`/explore/mood/${mood.id}`}>
      <SongCarousel ids={ids} context={{ type: 'mood', id: mood.id, label: `${mood.label} mood` }} label="Made for your mood" />
    </Shelf>
  );
}

/** This year's Bollywood: SK's own songs first, then new ones found when the shelf comes into view. */
function BestOfYear() {
  const [ref, seen] = useInView();
  const own = useMemo(() => catalogue.yearTracks(THIS_YEAR).map((t) => t.id), []);
  const online = useDiscover(seen ? `bestof:${THIS_YEAR}` : null, () => discoverApi.search(`bollywood ${THIS_YEAR}`, { country: 'IN', limit: 30 }));
  const ids = [...new Set([...own, ...online.ids])];
  const waiting = !own.length && (online.status === 'loading' || online.status === 'idle');
  return (
    <Shelf id="home-best" title={`Best of ${THIS_YEAR}`} subtitle="This year’s biggest Bollywood songs" to={`/best-of/${THIS_YEAR}`} innerRef={ref}>
      {ids.length > 0 && <SongCarousel ids={ids} context={{ type: 'best-of', id: String(THIS_YEAR), label: `Best of ${THIS_YEAR}` }} label={`Best of ${THIS_YEAR}`} />}
      {waiting && <ShelfSkeleton />}
      {!ids.length && online.status !== 'loading' && online.status !== 'idle' && <p className="sk-subtle">Nothing here right now.</p>}
    </Shelf>
  );
}

/**
 * Home is short on purpose: quick-play chips and at most six shelves, each about ten items.
 * Everything else is one tap away in Search → Browse all.
 */
export default function HomePage() {
  useDocumentTitle('Home');
  return (
    <div className="sk-page sk-home">
      <QuickPlay />
      <ContinueListening />
      <MoodShelf />
      <DiscoverShelf shelfId="bollywood-new" title="New releases" subtitle="Fresh from the biggest voices" to="/new" />
      <FreeShelf shelfId="free-lofi" title="Free & Ad-free" subtitle="Full songs, no ads, keep playing with the screen off" to="/free" />
      <BestOfYear />
      <Link to="/search" className="sk-browse-all">
        <LayoutGrid size={20} aria-hidden="true" />
        <span>Browse all</span>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
