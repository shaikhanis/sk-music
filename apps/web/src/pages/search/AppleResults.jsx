import { useState } from 'react';
import { useSelector } from 'react-redux';
import { ArtistCard, MediaCard } from '../../components/media/Cards.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Shelf } from '../../components/discover/Discover.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useDiscover } from '../../hooks/useDiscover.js';
import { catalogue } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

const keyOf = (title = '', artist = '') =>
  `${title.toLowerCase().replace(/\s*[([].*?[)\]]/g, '').replace(/[^a-z0-9]+/g, '')}|${artist.toLowerCase().split(/,|&/)[0].replace(/[^a-z0-9]+/g, '')}`;

function RowSkeleton() {
  return (
    <div className="sk-row-skeleton" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className="sk-row-skeleton__row">
          <span className="sk-skeleton sk-row-skeleton__art" />
          <span className="sk-row-skeleton__lines">
            <span className="sk-skeleton sk-row-skeleton__line" />
            <span className="sk-skeleton sk-row-skeleton__line is-short" />
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * More songs, artists and albums for a search, beyond SK's own songs (one cached request shared
 * by the three parts). Songs here are metadata: tapping one finds and plays the full song.
 * `part`: 'songs' | 'artists' | 'albums'.
 */
export function AppleResults({ query, catalogueTrackIds = [], part = 'songs', hasOwn = false }) {
  const country = useSelector((s) => s.settings.discoveryCountry ?? 'IN');
  const [expanded, setExpanded] = useState(false);
  const { status, data, ids } = useDiscover(`search:${country}:${query}`, () => discoverApi.search(query, { country, limit: 40 }));

  if (part === 'songs') {
    const known = new Set(catalogue.getTracks(catalogueTrackIds).map((t) => keyOf(t.title, catalogue.names(t.artistIds ?? [])[0] ?? t.artist ?? '')));
    const songIds = ids.filter((id) => {
      const t = catalogue.getTrack(id);
      return t && !known.has(keyOf(t.title, t.artist));
    });
    if (status === 'loading') return <RowSkeleton />;
    if (status !== 'ready' || !songIds.length) return null;
    const context = { type: 'apple-search', id: `${country}:${query}`, label: query };
    return (
      <Shelf id="res-more-songs" title={catalogueTrackIds.length ? 'More songs' : 'Songs'}>
        <TrackList trackIds={expanded ? songIds : songIds.slice(0, 6)} context={context} label="More song results" numbered={false} showSource={false} />
        {!expanded && songIds.length > 6 && (
          <Button size="sm" variant="ghost" onClick={() => setExpanded(true)}>
            Show more
          </Button>
        )}
      </Shelf>
    );
  }

  if (status !== 'ready') return null;
  if (part === 'artists') {
    if (!data.artists?.length) return null;
    return (
      <Shelf id="res-more-artists" title={hasOwn ? 'More artists' : 'Artists'}>
        <Carousel label={hasOwn ? 'More artists' : 'Artists'} itemWidth="var(--sk-card-w-artist, 132px)">
          {data.artists.slice(0, 10).map((a) => (
            <ArtistCard key={a.id} artist={{ id: `apple-${a.id}`, name: a.name }} to={`/discover/artist/${a.id}`} photo={null} subtitle={a.genre ?? 'Artist'} />
          ))}
        </Carousel>
      </Shelf>
    );
  }
  if (!data.albums?.length) return null;
  return (
    <Shelf id="res-more-albums" title="Albums & movies">
      <Carousel label="Albums and movies">
        {data.albums.slice(0, 10).map((a) => (
          <MediaCard key={a.id} to={`/discover/album/${a.id}`} seed={a.id} src={a.artwork} title={a.title.replace(/\s-\s(single|ep)$/i, '')} subtitle={[a.artist, a.year].filter(Boolean).join(' · ')} />
        ))}
      </Carousel>
    </Shelf>
  );
}
