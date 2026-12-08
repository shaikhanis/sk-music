import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Mic2, X } from 'lucide-react';
import { Artwork, ArtistPortrait } from '../artwork/Artwork.jsx';
import { ArtistLinks } from '../media/ArtistLinks.jsx';
import { IconButton } from '../ui/Button.jsx';
import { PlaybackStatusLine, SourcePanel } from './SourceInfo.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';
import { useCurrentTrack } from '../../hooks/usePlayback.js';
import { useArtistInfo } from '../../hooks/useArtistInfo.js';
import { catalogue } from '../../services/engine.js';
import { artSeed, sourceOf, trackArtwork, trackArtists } from '../../utils/media.js';

function ArtistAbout({ track }) {
  const artistId = track.artistIds?.[0] ?? null;
  const artist = artistId ? catalogue.getArtist(artistId) : null;
  const name = artist?.name ?? String(track.artist ?? '').split(/\s*(?:,|&)\s*/)[0];
  const { status, info } = useArtistInfo({ artistId, name });
  if (!name) return null;
  const photo = info?.image?.url ?? artist?.photo ?? null;
  return (
    <section className="sk-np__card" aria-label={`About ${name}`}>
      <h3 className="sk-np__card-title">About the artist</h3>
      <div className="sk-np__artist">
        <ArtistPortrait id={artistId ?? name} name={name} src={photo} size="sm" />
        <div className="sk-np__artist-text">
          {artist ? (
            <Link className="sk-np__artist-name" to={`/artist/${artist.id}`}>
              {name}
            </Link>
          ) : (
            <span className="sk-np__artist-name">{name}</span>
          )}
          {info?.description && <span className="sk-subtle sk-truncate">{info.description}</span>}
        </div>
      </div>
      {status === 'loading' && <p className="sk-subtle">Loading…</p>}
      {info?.extract && (
        <p className="sk-np__bio">
          {info.extract.length > 280 ? `${info.extract.slice(0, 277).trim()}…` : info.extract}{' '}
          <a className="sk-link" href={info.pageUrl} target="_blank" rel="noopener noreferrer">
            Wikipedia
          </a>
        </p>
      )}
      {photo && info?.image && (
        <p className="sk-np__credit">
          Photo: {info.image.author}, {info.image.license}
          {info.image.filePage && (
            <>
              {' '}
              (
              <a className="sk-link" href={info.image.filePage} target="_blank" rel="noopener noreferrer">
                source
              </a>
              )
            </>
          )}
        </p>
      )}
    </section>
  );
}

/**
 * Right-hand panel on wide screens: the song, where its sound comes from, the artist and what plays
 * next. Lyrics are not shown because SK has no licensed lyrics source; the panel says so.
 */
export function NowPlayingPanel() {
  const dispatch = useDispatch();
  const track = useCurrentTrack();
  const open = useSelector((s) => s.ui.nowPlayingPanel);
  const { queue, index } = useSelector((s) => s.player);
  if (!track || !open) return null;
  const source = sourceOf(track);
  const upcoming = catalogue.getTracks(queue.slice(index + 1, index + 6));
  return (
    <aside className="sk-np" aria-label="Now playing">
      <header className="sk-np__head">
        <p className="sk-np__context sk-truncate">{source?.label ?? 'Now playing'}</p>
        <IconButton icon={X} label="Hide the Now Playing panel" size="sm" onClick={() => dispatch(uiActions.setNowPlayingPanel(false))} />
      </header>
      <div className="sk-np__scroll">
        <Artwork seed={artSeed(track)} src={trackArtwork(track)} rounded="lg" className="sk-np__art" label={`Cover of ${source?.label ?? track.title}`} />
        <div className="sk-np__titles">
          <h2 className="sk-np__title">{track.title}</h2>
          <p className="sk-np__artists">
            <ArtistLinks ids={track.artistIds} fallback={trackArtists(track)} />
          </p>
          <PlaybackStatusLine />
        </div>
        <SourcePanel />
        <ArtistAbout track={track} />
        <section className="sk-np__card" aria-label="Next in queue">
          <div className="sk-np__card-head">
            <h3 className="sk-np__card-title">Next in queue</h3>
            <button type="button" className="sk-link sk-np__open-queue" onClick={() => dispatch(playerActions.setQueueOpen(true))}>
              Open queue
            </button>
          </div>
          {upcoming.length ? (
            <ol className="sk-np__next">
              {upcoming.map((t, i) => (
                <li key={`${t.id}-${i}`}>
                  <button type="button" className="sk-np__next-item" onClick={() => dispatch(playerActions.jumpTo(index + 1 + i))} aria-label={`Play ${t.title}`}>
                    <Artwork seed={artSeed(t)} src={trackArtwork(t)} size="xs" rounded="sm" />
                    <span className="sk-np__next-text">
                      <span className="sk-truncate">{t.title}</span>
                      <span className="sk-subtle sk-truncate">{trackArtists(t)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sk-subtle">Nothing queued. SK adds similar songs at the end when “Keep playing” is on.</p>
          )}
        </section>
        <section className="sk-np__card sk-np__lyrics" aria-label="Lyrics">
          <h3 className="sk-np__card-title">
            <Mic2 size={14} aria-hidden="true" /> Lyrics
          </h3>
          <p className="sk-subtle">Lyrics aren’t available. SK shows lyrics only from a licensed lyrics provider, and none is connected yet.</p>
        </section>
      </div>
    </aside>
  );
}
