import { Link, Navigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bookmark, BookmarkCheck, Play, Share2 } from 'lucide-react';
import { formatTotalDuration } from '@sk/shared';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { ArtistLinks } from '../../components/media/ArtistLinks.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { MediaCard } from '../../components/media/Cards.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { totalDuration } from '../../utils/media.js';
import { NotInCatalogue } from '../system/NotFoundPage.jsx';

export default function AlbumPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const album = catalogue.getAlbum(id);
  const saved = useSelector((s) => s.library.savedAlbumIds.includes(id));
  const { playList, share } = useTrackActions();
  useDocumentTitle(album?.title ?? 'Album');

  if (!album) return <NotInCatalogue kind="album" />;
  // Soundtracks are presented through the richer movie page.
  if (album.type === 'soundtrack' && album.movieId) return <Navigate to={`/movie/${album.movieId}`} replace />;

  const p = paletteFor(album.id);
  const context = { type: 'album', id: album.id, label: album.title };
  const more = album.artistIds
    .flatMap((a) => catalogue.getArtist(a).albumIds)
    .filter((a, i, arr) => a !== album.id && arr.indexOf(a) === i)
    .map((a) => catalogue.getAlbum(a))
    .filter((a) => a && a.type !== 'soundtrack');

  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={album.id} src={album.artwork ?? null} title={album.title} showTitle={!album.artwork} rounded="lg" label={`Cover art for ${album.title}`} />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">{album.type === 'ep' ? 'EP' : 'Album'}</p>
          <h1 className="sk-hero__title">{album.title}</h1>
          <div className="sk-hero__meta">
            <ArtistLinks ids={album.artistIds} />
            <span>{album.year}</span>
            <span>{catalogue.languageLabel(album.language)}</span>
            <span>
              {album.trackIds.length} {album.trackIds.length === 1 ? 'song' : 'songs'} · {formatTotalDuration(totalDuration(album.trackIds))}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(album.trackIds, 0, context)}>
              Play
            </Button>
            <Button variant="ghost" icon={saved ? BookmarkCheck : Bookmark} aria-pressed={saved} onClick={() => dispatch(libraryActions.toggleSaveAlbum(album.id))}>
              {saved ? 'In your library' : 'Save album'}
            </Button>
            <Button variant="ghost" icon={Share2} onClick={() => share(`/album/${album.id}`, album.title)}>
              Share
            </Button>
          </div>
        </div>
      </header>

      <Section id="album-tracks" title="Songs" description="Only songs present in the demo catalogue are shown.">
        <TrackList trackIds={album.trackIds} context={context} showSource={false} label={`${album.title} songs`} />
      </Section>

      {more.length > 0 && (
        <Section id="album-more" title={`More from ${catalogue.names(album.artistIds)[0]}`}>
          <Carousel label="More albums">
            {more.map((a) => (
              <MediaCard key={a.id} to={`/album/${a.id}`} seed={a.id} src={a.artwork ?? null} title={a.title} subtitle={String(a.year)} trackIds={a.trackIds} context={{ type: 'album', id: a.id, label: a.title }} />
            ))}
          </Carousel>
        </Section>
      )}
      <p className="sk-subtle">
        {album.artwork ? 'Cover art: Apple.' : 'No official cover art was found, so SK shows a generated cover.'} <Link className="sk-link" to="/settings">About SK</Link>
      </p>
    </div>
  );
}
