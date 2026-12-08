import { useState } from 'react';
import { SHELVES } from '@sk/music-engine/discover/shelves';
import { MediaCard } from '../media/Cards.jsx';
import { Carousel } from '../ui/Carousel.jsx';
import { Section } from '../ui/Section.jsx';
import { Button } from '../ui/Button.jsx';
import { catalogue } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { discoverErrorText, useDiscover, useInView } from '../../hooks/useDiscover.js';
import { artSeed, discoverAlbumPath, trackArtwork } from '../../utils/media.js';


/** Short honest line shown wherever Apple songs appear. */
export function DiscoverNote() {
  return (
    <p className="sk-section-note sk-discover-note">
      Songs and artwork from Apple’s catalogue. SK plays the full song from its official YouTube upload whenever it can find one. If it can’t, you can hear Apple’s 30-second preview here, or open the full song on YouTube.
    </p>
  );
}

/** Carousel of registered song ids; the card opens the album and its button plays from that song. */
export function SongCarousel({ ids, context, label }) {
  const tracks = catalogue.getTracks(ids);
  return (
    <Carousel label={label}>
      {tracks.map((t, i) => (
        <MediaCard
          key={t.id}
          to={discoverAlbumPath(t) ?? (t.movieId ? `/movie/${t.movieId}` : `/search?q=${encodeURIComponent(t.title)}`)}
          seed={artSeed(t)}
          src={trackArtwork(t)}
          title={t.title}
          subtitle={t.artist ?? catalogue.names(t.artistIds ?? []).join(', ')}
          badge={t.explicit ? 'E' : undefined}
          trackIds={[...ids.slice(i), ...ids.slice(0, i)]}
          context={{ ...context, id: `${context.id}:${t.id}` }}
        />
      ))}
    </Carousel>
  );
}

function ShelfSkeleton() {
  return (
    <div className="sk-shelf-skeleton" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} className="sk-shelf-skeleton__card" />
      ))}
    </div>
  );
}

/**
 * An editorial shelf (the topic is chosen by SK, see discover/shelves.js) or an iTunes Store
 * chart, filled live from Apple's catalogue when it scrolls into view.
 */
export function DiscoverShelf({ shelfId, eyebrow }) {
  const def = SHELVES[shelfId];
  const label = eyebrow ?? (def?.chart ? 'Chart · iTunes Store' : 'Editorial · from Apple’s catalogue');
  const [ref, seen] = useInView();
  const [attempt, setAttempt] = useState(0);
  const { status, ids, error } = useDiscover(seen && def ? `shelf:${shelfId}:${attempt}` : null, () => discoverApi.shelf(shelfId));
  if (!def) return null;
  return (
    <div ref={ref} className="sk-shelf">
      <Section id={`shelf-${shelfId}`} eyebrow={label} title={def.title} description={def.subtitle}>
        {status === 'ready' && ids.length > 0 && <SongCarousel ids={ids} context={{ type: 'shelf', id: shelfId, label: def.title }} label={def.title} />}
        {status === 'ready' && ids.length === 0 && <p className="sk-subtle">Nothing on this shelf right now.</p>}
        {status === 'error' && (
          <p className="sk-subtle sk-shelf__error" role="status">
            {discoverErrorText(error)}{' '}
            <Button size="sm" variant="ghost" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          </p>
        )}
        {(status === 'loading' || status === 'idle') && <ShelfSkeleton />}
      </Section>
    </div>
  );
}
