import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ExternalLink, Play } from 'lucide-react';
import { ArtistPortrait } from '../../components/artwork/Artwork.jsx';
import { DiscoverNote } from '../../components/discover/Discover.jsx';
import { PhotoCredit, WikipediaSource } from '../../components/discover/Credits.jsx';
import { MediaCard } from '../../components/media/Cards.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, PageLoader } from '../../components/ui/Primitives.jsx';
import { discoverErrorText, useDiscover } from '../../hooks/useDiscover.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { discoverApi } from '../../services/streams/streamsApi.js';

const VALID_ID = /^\d{1,12}$/;

function Releases({ id, title, albums }) {
  if (!albums?.length) return null;
  return (
    <Section id={id} title={title}>
      <Carousel label={title}>
        {albums.map((a) => (
          <MediaCard key={a.id} to={`/discover/album/${a.id}`} seed={a.id} src={a.artwork} title={a.title.replace(/\s-\s(single|ep)$/i, '')} subtitle={[a.year, a.movieTitle ? 'Soundtrack' : null].filter(Boolean).join(' · ')} />
        ))}
      </Carousel>
    </Section>
  );
}


/** An artist from Apple's catalogue, with a Wikipedia summary and a freely licensed photo when one exists. */
export default function DiscoverArtistPage() {
  const { id } = useParams();
  const country = useSelector((s) => s.settings.discoveryCountry ?? 'IN');
  const valid = VALID_ID.test(id ?? '');
  const { status, data, ids, error } = useDiscover(valid ? `artist:${id}:${country}` : null, () => discoverApi.artist(id, country));
  const { playList } = useTrackActions();
  const artist = data?.artist ?? null;
  useDocumentTitle(artist?.name ?? 'Artist');

  if (!valid || status === 'error') {
    return (
      <div className="sk-page">
        <header className="sk-page-head">
          <h1 className="sk-page-head__title">Artist not available</h1>
        </header>
        <EmptyState title={valid ? 'Could not load this artist' : 'This link is not an artist'}>
          {valid ? discoverErrorText(error) : 'Check the link and try again.'} <Link className="sk-link" to="/artists">Browse artists</Link>.
        </EmptyState>
      </div>
    );
  }
  if (status !== 'ready' || !artist) {
    return (
      <div className="sk-page">
        <h1 className="sk-sr-only">Loading artist</h1>
        <PageLoader />
      </div>
    );
  }

  const info = data.info;
  const photo = info?.image?.url ?? null;
  const context = { type: 'apple-artist', id: artist.id, label: artist.name };

  return (
    <div className="sk-page">
      <header className="sk-hero">
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <ArtistPortrait id={artist.id} name={artist.name} src={photo} size="xl" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">{['Artist', artist.genre].filter(Boolean).join(' · ')}</p>
          <h1 className="sk-hero__title">{artist.name}</h1>
          {info?.description && <p className="sk-hero__desc">{info.description}</p>}
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} disabled={!ids.length} onClick={() => playList(ids, 0, context)}>
              Play
            </Button>
            {artist.sourceUrl && (
              <Button variant="ghost" icon={ExternalLink} href={artist.sourceUrl}>
                Apple Music
              </Button>
            )}
          </div>
        </div>
      </header>

      {info?.extract && (
        <Section id="artist-about" title="About">
          <div className="sk-about">
            <p>{info.extract}</p>
            <WikipediaSource info={info} />
            <PhotoCredit image={photo ? info.image : null} />
          </div>
        </Section>
      )}

      <DiscoverNote />
      <Section id="artist-songs" title="Songs">
        {ids.length ? <TrackList trackIds={ids.slice(0, 20)} context={context} label={`${artist.name} songs`} /> : <p className="sk-subtle">Apple lists no songs for this artist in your region.</p>}
      </Section>
      <Releases id="artist-albums" title="Albums" albums={data.albums} />
      <Releases id="artist-singles" title="Singles and EPs" albums={data.singles} />
    </div>
  );
}
