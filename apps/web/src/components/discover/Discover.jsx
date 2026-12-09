import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ChevronRight, Pause, Play } from 'lucide-react';
import { SHELVES } from '@sk/music-engine/discover/shelves';
import { Artwork } from '../artwork/Artwork.jsx';
import { Carousel } from '../ui/Carousel.jsx';
import { Button } from '../ui/Button.jsx';
import { catalogue } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { useDiscover, useInView } from '../../hooks/useDiscover.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { selectCurrentTrackId } from '../../features/player/playerSlice.js';
import { artSeed, trackArtists, trackArtwork } from '../../utils/media.js';

/** Carousels stay short: about ten items, the rest behind "See all". */
export const SHELF_LIMIT = 10;

/**
 * A song as a card: tapping it plays it right here (the queue is the rest of the row).
 * Songs from charts and new releases are metadata only; the player finds the full song on tap.
 */
export function SongCard({ track, onPlay, badge = null }) {
  const current = useSelector((s) => selectCurrentTrackId(s) === track.id);
  const playing = useSelector((s) => s.player.isPlaying) && current;
  return (
    <article className={`sk-song-card ${current ? 'is-current' : ''}`}>
      <button type="button" className="sk-song-card__hit" onClick={onPlay} aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}>
        <span className="sk-song-card__art">
          <Artwork seed={artSeed(track)} src={trackArtwork(track)} rounded="md" />
          {badge && <span className="sk-tag sk-song-card__tag">{badge}</span>}
          <span className="sk-song-card__play" aria-hidden="true">
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </span>
        </span>
        <span className="sk-song-card__title sk-truncate">{track.title}</span>
        <span className="sk-song-card__sub sk-truncate">{trackArtists(track)}</span>
      </button>
    </article>
  );
}

/** A row of songs that play on tap. */
export function SongCarousel({ ids, context, label, limit = SHELF_LIMIT }) {
  const { playOrToggle } = useTrackActions();
  const list = ids.slice(0, limit);
  const tracks = catalogue.getTracks(list);
  return (
    <Carousel label={label}>
      {tracks.map((t, i) => (
        <SongCard key={t.id} track={t} onPlay={() => playOrToggle(list, i, context)} />
      ))}
    </Carousel>
  );
}

/** Shelf header: title, optional subtitle and a "See all" link. */
export function ShelfHeader({ id, title, subtitle, to, seeAllLabel = 'See all' }) {
  return (
    <header className="sk-shelf__head">
      <div className="sk-shelf__titles">
        <h2 id={id} className="sk-shelf__title">
          {title}
        </h2>
        {subtitle && <p className="sk-shelf__sub">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="sk-shelf__all" aria-label={`${seeAllLabel}: ${title}`}>
          {seeAllLabel}
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
    </header>
  );
}

/** Placeholder cards with fixed proportions: no layout shift when the real ones arrive. */
export function ShelfSkeleton({ count = 6 }) {
  return (
    <div className="sk-shelf-skeleton" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="sk-shelf-skeleton__card">
          <span className="sk-skeleton sk-shelf-skeleton__art" />
          <span className="sk-skeleton sk-shelf-skeleton__line" />
          <span className="sk-skeleton sk-shelf-skeleton__line is-short" />
        </span>
      ))}
    </div>
  );
}

/** One shelf section with a friendly fallback when it cannot load. */
export function Shelf({ id, title, subtitle, to, children, innerRef }) {
  return (
    <section ref={innerRef} className="sk-shelf" aria-labelledby={id}>
      <ShelfHeader id={id} title={title} subtitle={subtitle} to={to} />
      {children}
    </section>
  );
}

export function ShelfRetry({ onRetry }) {
  return (
    <p className="sk-shelf__error" role="status">
      Couldn’t load these songs.{' '}
      <Button size="sm" variant="ghost" onClick={onRetry}>
        Try again
      </Button>
    </p>
  );
}

/**
 * An editorial shelf or an iTunes chart, filled live when it scrolls near the screen.
 * The songs are metadata; tapping one finds and plays the full song.
 */
export function DiscoverShelf({ shelfId, title, subtitle, to = null }) {
  const def = SHELVES[shelfId];
  const [ref, seen] = useInView();
  const [attempt, setAttempt] = useState(0);
  const { status, ids } = useDiscover(seen && def ? `shelf:${shelfId}:${attempt}` : null, () => discoverApi.shelf(shelfId));
  if (!def) return null;
  const heading = title ?? def.title;
  return (
    <Shelf id={`shelf-${shelfId}`} title={heading} subtitle={subtitle ?? def.subtitle} to={to} innerRef={ref}>
      {status === 'ready' && ids.length > 0 && <SongCarousel ids={ids} context={{ type: 'shelf', id: shelfId, label: heading }} label={heading} />}
      {status === 'ready' && ids.length === 0 && <p className="sk-subtle">Nothing new here right now.</p>}
      {status === 'error' && <ShelfRetry onRetry={() => setAttempt((n) => n + 1)} />}
      {(status === 'loading' || status === 'idle') && <ShelfSkeleton />}
    </Shelf>
  );
}
