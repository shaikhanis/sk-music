import { useState } from 'react';
import { ARCHIVE_SHELVES } from '@sk/music-engine/providers/archive';
import { MediaCard } from '../media/Cards.jsx';
import { Carousel } from '../ui/Carousel.jsx';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { useDiscover, useInView } from '../../hooks/useDiscover.js';
import { freeReleasePath } from '../../utils/media.js';
import { SHELF_LIMIT, Shelf, ShelfRetry, ShelfSkeleton } from './Discover.jsx';

/** One short, friendly line where free music appears. */
export function FreeMusicNote() {
  return <p className="sk-section-note">Full songs, free and ad-free. They keep playing when the screen turns off.</p>;
}

/** Release cards tagged "Ad-free": the card opens the release, where its songs play. */
export function ReleaseCarousel({ items, label, limit = SHELF_LIMIT }) {
  return (
    <Carousel label={label}>
      {items.slice(0, limit).map((r) => (
        <MediaCard key={r.id} to={freeReleasePath(r.id)} seed={r.id} src={r.artwork} title={r.title} subtitle={r.artist} badge="Ad-free" />
      ))}
    </Carousel>
  );
}

/** One curated shelf of free netlabel releases, loaded when it scrolls into view. */
export function FreeShelf({ shelfId, title, subtitle, to = null }) {
  const def = ARCHIVE_SHELVES[shelfId];
  const [ref, seen] = useInView();
  const [attempt, setAttempt] = useState(0);
  const { status, data } = useDiscover(seen && def ? `free-shelf:${shelfId}:${attempt}` : null, () => discoverApi.freeShelf(shelfId));
  if (!def) return null;
  const items = data?.items ?? [];
  const heading = title ?? def.title;
  return (
    <Shelf id={`free-${shelfId}`} title={heading} subtitle={subtitle ?? def.subtitle} to={to} innerRef={ref}>
      {status === 'ready' && items.length > 0 && <ReleaseCarousel items={items} label={heading} />}
      {status === 'ready' && items.length === 0 && <p className="sk-subtle">Nothing here right now.</p>}
      {status === 'error' && <ShelfRetry onRetry={() => setAttempt((n) => n + 1)} />}
      {(status === 'loading' || status === 'idle') && <ShelfSkeleton />}
    </Shelf>
  );
}

/** Free full songs matching a search; shown only when something matches. */
export function FreeResults({ query }) {
  const [ref, seen] = useInView('200px');
  const q = query.trim();
  const { status, data } = useDiscover(seen && q.length >= 2 ? `free-search:${q.toLowerCase()}` : null, () => discoverApi.freeSearch(q));
  const items = data?.items ?? [];
  return (
    <div ref={ref}>
      {status === 'ready' && items.length > 0 && (
        <Shelf id="search-free" title="Free & Ad-free">
          <ReleaseCarousel items={items} label="Free and ad-free results" />
        </Shelf>
      )}
    </div>
  );
}
