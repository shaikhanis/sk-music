import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Play, Scale } from 'lucide-react';
import { ARCHIVE_ID } from '@sk/music-engine/providers/archive';
import { formatTotalDuration } from '@sk/shared';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { FreeMusicNote } from '../../components/discover/FreeMusic.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, PageLoader } from '../../components/ui/Primitives.jsx';
import { discoverErrorText, useDiscover } from '../../hooks/useDiscover.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { totalDuration } from '../../utils/media.js';

/** One netlabel release from the Internet Archive, with its licence and full-length songs. */
export default function FreeReleasePage() {
  const { id } = useParams();
  const valid = ARCHIVE_ID.test(id ?? '');
  const { status, data, ids, error } = useDiscover(valid ? `free-release:${id}` : null, () =>
    discoverApi.freeRelease(id).then((res) => (res.ok ? { ...res, data: { ...res.data, songs: res.data.tracks } } : res)),
  );
  const item = data?.item ?? null;
  const { playList } = useTrackActions();
  useDocumentTitle(item?.title ?? 'Free release');

  if (!valid || status === 'error') {
    return (
      <div className="sk-page">
        <header className="sk-page-head">
          <h1 className="sk-page-head__title">Release not available</h1>
        </header>
        <EmptyState title={valid ? 'Could not load this release' : 'This link is not a release'}>
          {valid ? discoverErrorText(error) : 'Check the link and try again.'} <Link className="sk-link" to="/free">Browse free music</Link>.
        </EmptyState>
      </div>
    );
  }
  if (status !== 'ready' || !item) {
    return (
      <div className="sk-page">
        <h1 className="sk-sr-only">Loading release</h1>
        <PageLoader />
      </div>
    );
  }

  const p = paletteFor(item.id);
  const context = { type: 'free-release', id: item.id, label: item.title };

  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 60% 45%)`, '--sk-hero-b': `hsl(${p.b} 60% 35%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={item.id} src={item.artwork} rounded="lg" label={`Cover art for ${item.title}`} />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">Free release · full length</p>
          <h1 className="sk-hero__title">{item.title}</h1>
          <div className="sk-hero__meta">
            <span>{item.artist}</span>
            {item.year && <span>{item.year}</span>}
            <span>
              {ids.length} {ids.length === 1 ? 'song' : 'songs'}
              {ids.length > 0 && ` · ${formatTotalDuration(totalDuration(ids))}`}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} disabled={!ids.length} onClick={() => playList(ids, 0, context)}>
              Play
            </Button>
            {item.licenseUrl && (
              <Button variant="ghost" icon={Scale} href={item.licenseUrl}>
                {item.license}
              </Button>
            )}
            <Button variant="ghost" icon={ExternalLink} href={item.sourceUrl}>
              Internet Archive
            </Button>
          </div>
        </div>
      </header>
      <FreeMusicNote />
      <Section id="release-tracks" title="Songs">
        {ids.length ? (
          <TrackList trackIds={ids} context={context} label={`${item.title} songs`} />
        ) : (
          <p className="sk-subtle">This release has no songs SK can play: it is not a netlabel release with a Creative Commons licence, or it has no MP3 files.</p>
        )}
      </Section>
      <p className="sk-subtle">
        Released by {item.artist}
        {item.license ? ` under ${item.license}` : ''}. Hosted by the Internet Archive. Free to listen; not for commercial use unless the licence allows it.
      </p>
    </div>
  );
}
