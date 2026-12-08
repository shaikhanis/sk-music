import { Link, useParams } from 'react-router-dom';
import { REGION_PAGES } from '@sk/music-engine/discover/shelves';
import { DiscoverNote, DiscoverShelf } from '../../components/discover/Discover.jsx';
import { ArtistCard } from '../../components/media/Cards.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import NotFoundPage from '../system/NotFoundPage.jsx';

/** Catalogue artists that belong on a region page (their songs play from SK's curated sources). */
const CATALOGUE_ARTISTS = {
  pakistani: (a) => /pakistan/i.test(a.origin ?? ''),
  indian: (a) => /india/i.test(a.origin ?? ''),
  international: (a) => a.origin && !/india|pakistan/i.test(a.origin),
};

/** Indian, Pakistani, regional, international and New Releases: editorial shelves filled live. */
export default function RegionPage({ region: regionProp = null }) {
  const params = useParams();
  const region = regionProp ?? params.region;
  const page = Object.hasOwn(REGION_PAGES, region ?? '') ? REGION_PAGES[region] : null;
  useDocumentTitle(page?.title ?? 'Music');
  if (!page) return <NotFoundPage />;
  const pick = CATALOGUE_ARTISTS[region];
  const artists = pick ? catalogue.allArtists().filter(pick).slice(0, 16) : [];

  return (
    <div className="sk-page sk-region">
      <header className="sk-page-head">
        <p className="sk-eyebrow">{region === 'new' ? 'Updated daily' : 'Music'}</p>
        <h1 className="sk-page-head__title">{page.title}</h1>
        <p className="sk-muted">{page.subtitle}</p>
        <DiscoverNote />
      </header>
      {page.shelves.map((id) => (
        <DiscoverShelf key={id} shelfId={id} />
      ))}
      {artists.length > 0 && (
        <Section id="region-artists" eyebrow="In the SK catalogue" title="Artists" action="All artists" actionTo="/artists">
          <Carousel label="Artists" itemWidth="var(--sk-card-w-artist, 150px)">
            {artists.map((a) => (
              <ArtistCard key={a.id} artist={a} subtitle={a.origin} />
            ))}
          </Carousel>
        </Section>
      )}
      <p className="sk-subtle">
        Looking for something else? <Link className="sk-link" to="/search">Search any song, artist or album</Link>.
      </p>
    </div>
  );
}
