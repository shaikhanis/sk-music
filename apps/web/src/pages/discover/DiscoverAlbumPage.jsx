import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ExternalLink, Play, Share2 } from 'lucide-react';
import { formatTotalDuration } from '@sk/shared';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { DiscoverNote } from '../../components/discover/Discover.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, PageLoader } from '../../components/ui/Primitives.jsx';
import { discoverErrorText, useDiscover } from '../../hooks/useDiscover.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { totalDuration } from '../../utils/media.js';

const VALID_ID = /^\d{1,12}$/;

/** An album or film soundtrack from Apple's catalogue (metadata; songs resolve like any other). */
export default function DiscoverAlbumPage() {
  const { id } = useParams();
  const country = useSelector((s) => s.settings.discoveryCountry ?? 'IN');
  const valid = VALID_ID.test(id ?? '');
  const { status, data, ids, error } = useDiscover(valid ? `album:${id}:${country}` : null, () => discoverApi.album(id, country));
  const album = data?.album ?? null;
  const { playList, share } = useTrackActions();
  useDocumentTitle(album?.title ?? 'Album');

  if (!valid || status === 'error') {
    return (
      <div className="sk-page">
        <header className="sk-page-head">
          <h1 className="sk-page-head__title">Album not available</h1>
        </header>
        <EmptyState title={valid ? 'Could not load this album' : 'This link is not an album'}>
          {valid ? discoverErrorText(error) : 'Check the link and try again.'} <Link className="sk-link" to="/search">Search instead</Link>.
        </EmptyState>
      </div>
    );
  }
  if (status !== 'ready' || !album) {
    return (
      <div className="sk-page">
        <h1 className="sk-sr-only">Loading album</h1>
        <PageLoader />
      </div>
    );
  }

  const p = paletteFor(album.id);
  const context = { type: 'apple-album', id: album.id, label: album.title };
  const kind = album.movieTitle ? 'Soundtrack' : album.isSingle ? 'Single' : 'Album';

  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 60% 45%)`, '--sk-hero-b': `hsl(${p.b} 60% 35%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={album.id} src={album.artwork} rounded="lg" label={`Cover art for ${album.title}`} />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">{kind}</p>
          <h1 className="sk-hero__title">{album.title}</h1>
          <div className="sk-hero__meta">
            {album.artistId ? (
              <Link className="sk-link" to={`/discover/artist/${album.artistId}`}>
                {album.artist}
              </Link>
            ) : (
              <span>{album.artist}</span>
            )}
            {album.year && <span>{album.year}</span>}
            {album.genre && <span>{album.genre}</span>}
            <span>
              {ids.length} {ids.length === 1 ? 'song' : 'songs'}
              {ids.length > 0 && ` · ${formatTotalDuration(totalDuration(ids))}`}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} disabled={!ids.length} onClick={() => playList(ids, 0, context)}>
              Play
            </Button>
            <Button variant="ghost" icon={Share2} onClick={() => share(`/discover/album/${album.id}`, album.title)}>
              Share
            </Button>
            {album.sourceUrl && (
              <Button variant="ghost" icon={ExternalLink} href={album.sourceUrl}>
                Apple Music
              </Button>
            )}
          </div>
        </div>
      </header>
      <DiscoverNote />
      <Section id="album-tracks" title="Songs">
        {ids.length ? <TrackList trackIds={ids} context={context} label={`${album.title} songs`} /> : <p className="sk-subtle">Apple lists no songs for this release in your region.</p>}
      </Section>
      <p className="sk-subtle">Cover art and song details: Apple. Release details can differ by country; change the discovery country in Settings › Audio.</p>
    </div>
  );
}
