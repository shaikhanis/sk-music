import { useState } from 'react';
import { ARCHIVE_SHELVES } from '@sk/music-engine/providers/archive';
import { MediaCard } from '../media/Cards.jsx';
import { Carousel } from '../ui/Carousel.jsx';
import { Section } from '../ui/Section.jsx';
import { Button } from '../ui/Button.jsx';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { discoverErrorText, useDiscover, useInView } from '../../hooks/useDiscover.js';
import { freeReleasePath } from '../../utils/media.js';

/** The honest line shown wherever Internet Archive music appears. */
export function FreeMusicNote() {
  return (
    <p className="sk-section-note sk-discover-note">
      Full-length songs that independent netlabels publish for free under Creative Commons licences, via the Internet Archive. They play as audio files, so they can keep playing with the screen off where the browser allows it. Each release shows its licence.
    </p>
  );
}

/** Release cards: the card opens the release, where its songs play. */
export function ReleaseCarousel({ items, label }) {
  return (
    <Carousel label={label}>
      {items.map((r) => (
        <MediaCard key={r.id} to={freeReleasePath(r.id)} seed={r.id} src={r.artwork} title={r.title} subtitle={[r.artist, r.license].filter(Boolean).join(' · ')} />
      ))}
    </Carousel>
  );
}

function Skeleton() {
  return (
    <div className="sk-shelf-skeleton" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="sk-shelf-skeleton__card" />
      ))}
    </div>
  );
}

/** One curated shelf of free netlabel releases, loaded when it scrolls into view. */
export function FreeShelf({ shelfId }) {
  const def = ARCHIVE_SHELVES[shelfId];
  const [ref, seen] = useInView();
  const [attempt, setAttempt] = useState(0);
  const { status, data, error } = useDiscover(seen && def ? `free-shelf:${shelfId}:${attempt}` : null, () => discoverApi.freeShelf(shelfId));
  if (!def) return null;
  const items = data?.items ?? [];
  return (
    <div ref={ref} className="sk-shelf">
      <Section id={`free-${shelfId}`} eyebrow="Free · Creative Commons" title={def.title} description={def.subtitle}>
        {status === 'ready' && items.length > 0 && <ReleaseCarousel items={items} label={def.title} />}
        {status === 'ready' && items.length === 0 && <p className="sk-subtle">Nothing on this shelf right now.</p>}
        {status === 'error' && (
          <p className="sk-subtle sk-shelf__error" role="status">
            {discoverErrorText(error)}{' '}
            <Button size="sm" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </p>
        )}
        {(status === 'loading' || status === 'idle') && <Skeleton />}
      </Section>
    </div>
  );
}

/** Search results from the Internet Archive; shown only when something matches. */
export function FreeResults({ query }) {
  const [ref, seen] = useInView('200px');
  const q = query.trim();
  const { status, data } = useDiscover(seen && q.length >= 2 ? `free-search:${q.toLowerCase()}` : null, () => discoverApi.freeSearch(q));
  const items = data?.items ?? [];
  return (
    <div ref={ref}>
      {status === 'ready' && items.length > 0 && (
        <Section id="search-free" eyebrow="Free · Creative Commons" title="Free full-length music" description="Netlabel releases on the Internet Archive that match your search.">
          <ReleaseCarousel items={items} label="Free full-length music" />
        </Section>
      )}
    </div>
  );
}
