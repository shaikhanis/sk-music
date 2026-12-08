import { Link, useParams } from 'react-router-dom';
import { SongCarousel } from '../../components/discover/Discover.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { discoverErrorText, useDiscover } from '../../hooks/useDiscover.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

const FIRST_YEAR = 2000;
const LAST_YEAR = 2026;
const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => LAST_YEAR - i);

/** "Bollywood Best of 2013": the catalogue's Hindi film songs of that year, then Apple's catalogue. */
export default function BestOfYearPage() {
  const params = useParams();
  const asked = Number.parseInt(params.year ?? '', 10);
  const year = Number.isInteger(asked) && asked >= FIRST_YEAR && asked <= LAST_YEAR ? asked : LAST_YEAR;
  useDocumentTitle(`Bollywood Best of ${year}`);
  const own = catalogue.yearTracks(year).map((t) => t.id);
  const online = useDiscover(`bestof:${year}`, () => discoverApi.search(`bollywood ${year}`, { country: 'IN', limit: 30 }));
  const onlineIds = online.ids.filter((id) => catalogue.getTrack(id)?.year === year || !catalogue.getTrack(id)?.year);
  const context = { type: 'best-of', id: String(year), label: `Bollywood Best of ${year}` };

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Bollywood Best of Year</p>
        <h1 className="sk-page-head__title">Bollywood Best of {year}</h1>
        <p className="sk-muted">Film songs released in {year}. Ad-free where a free full-length source exists; otherwise in YouTube’s official player.</p>
      </header>
      <nav className="sk-chip-row sk-chip-row--scroll" aria-label="Choose a year">
        {YEARS.map((y) => (
          <Link key={y} to={`/best-of/${y}`} className={`sk-chip ${y === year ? 'is-selected' : ''}`} aria-current={y === year ? 'page' : undefined}>
            {y}
          </Link>
        ))}
      </nav>
      <Section id="best-own" title={`From the SK catalogue (${own.length})`}>
        {own.length ? <TrackList trackIds={own} context={context} label={`Bollywood ${year}`} /> : <p className="sk-muted">The SK catalogue has no Hindi film songs from {year} yet.</p>}
      </Section>
      <Section id="best-online" title="More from that year" description="From Apple’s catalogue (metadata); SK finds a playable full version for each.">
        {online.status === 'loading' && <p className="sk-muted">Loading…</p>}
        {online.status === 'error' && <EmptyState title="Couldn’t load more songs">{discoverErrorText(online.error)}</EmptyState>}
        {online.status === 'ready' && (onlineIds.length ? <SongCarousel ids={onlineIds} context={context} label={`More Bollywood songs from ${year}`} /> : <p className="sk-muted">No more songs found for {year}.</p>)}
      </Section>
    </div>
  );
}
