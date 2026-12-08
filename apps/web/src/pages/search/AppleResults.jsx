import { useState } from 'react';
import { useSelector } from 'react-redux';
import { ArtistCard, MediaCard } from '../../components/media/Cards.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DiscoverNote } from '../../components/discover/Discover.jsx';
import { discoverErrorText, useDiscover } from '../../hooks/useDiscover.js';
import { catalogue } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

const COUNTRY_NAMES = { IN: 'India', PK: 'Pakistan', US: 'United States', GB: 'United Kingdom', AE: 'UAE' };
const keyOf = (title = '', artist = '') =>
  `${title.toLowerCase().replace(/\s*[([].*?[)\]]/g, '').replace(/[^a-z0-9]+/g, '')}|${artist.toLowerCase().split(/,|&/)[0].replace(/[^a-z0-9]+/g, '')}`;

/**
 * Songs, artists and albums from Apple's catalogue for a search, after the SK catalogue's own
 * results. Songs already shown from the SK catalogue are left out.
 */
export function AppleResults({ query, catalogueTrackIds = [], showAll = false }) {
  const country = useSelector((s) => s.settings.discoveryCountry ?? 'IN');
  const [expanded, setExpanded] = useState(showAll);
  const { status, data, ids, error } = useDiscover(`search:${country}:${query}`, () => discoverApi.search(query, { country, limit: 40 }));

  const known = new Set(
    catalogue.getTracks(catalogueTrackIds).map((t) => keyOf(t.title, catalogue.names(t.artistIds ?? [])[0] ?? t.artist ?? '')),
  );
  const songIds = ids.filter((id) => {
    const t = catalogue.getTrack(id);
    return t && !known.has(keyOf(t.title, t.artist));
  });
  const context = { type: 'apple-search', id: `${country}:${query}`, label: `Search: ${query}` };

  return (
    <Section id="res-apple" eyebrow={`From Apple’s catalogue · ${COUNTRY_NAMES[country] ?? country}`} title="More songs, artists and albums">
      {status === 'loading' && <p className="sk-subtle">Searching Apple’s catalogue…</p>}
      {status === 'error' && (
        <p className="sk-subtle" role="status">
          {discoverErrorText(error)}
        </p>
      )}
      {status === 'ready' && (
        <>
          {songIds.length > 0 ? (
            <>
              <TrackList trackIds={expanded ? songIds : songIds.slice(0, 8)} context={context} label="Apple catalogue songs" />
              {!expanded && songIds.length > 8 && (
                <Button size="sm" variant="ghost" onClick={() => setExpanded(true)}>
                  Show all {songIds.length} songs
                </Button>
              )}
            </>
          ) : (
            <p className="sk-subtle">No other songs found in Apple’s catalogue for “{query}”.</p>
          )}
          {data.artists?.length > 0 && (
            <div className="sk-stream-results">
              <h3 className="sk-eyebrow">Artists</h3>
              <Carousel label="Apple catalogue artists" itemWidth="var(--sk-card-w-artist, 150px)">
                {data.artists.map((a) => (
                  <ArtistCard key={a.id} artist={{ id: `apple-${a.id}`, name: a.name }} to={`/discover/artist/${a.id}`} photo={null} subtitle={a.genre ?? 'Artist'} />
                ))}
              </Carousel>
            </div>
          )}
          {data.albums?.length > 0 && (
            <div className="sk-stream-results">
              <h3 className="sk-eyebrow">Albums and soundtracks</h3>
              <Carousel label="Apple catalogue albums">
                {data.albums.map((a) => (
                  <MediaCard key={a.id} to={`/discover/album/${a.id}`} seed={a.id} src={a.artwork} title={a.title.replace(/\s-\s(single|ep)$/i, '')} subtitle={[a.artist, a.year].filter(Boolean).join(' · ')} />
                ))}
              </Carousel>
            </div>
          )}
          <DiscoverNote />
        </>
      )}
    </Section>
  );
}
