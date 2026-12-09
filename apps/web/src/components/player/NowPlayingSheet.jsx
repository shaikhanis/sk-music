import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronDown, Heart, ListMusic, ListPlus } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { IconButton } from '../ui/Button.jsx';
import { Artwork } from '../artwork/Artwork.jsx';
import { ArtistLinks } from '../media/ArtistLinks.jsx';
import { TrackMenu } from '../media/TrackMenu.jsx';
import { ProgressBar, TransportControls, VolumeControl } from './Controls.jsx';
import { PlaybackStatusLine, SourcePanel } from './SourceInfo.jsx';
import { setVideoSlot } from './videoSlot.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { useCurrentTrack, usePlaybackStatus } from '../../hooks/usePlayback.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { catalogue } from '../../services/engine.js';
import { artSeed, sourceOf, trackArtists, trackArtwork } from '../../utils/media.js';

/**
 * The Now Playing sheet: slides up from the mini player, closes with a downward swipe, the
 * chevron, Escape or the phone's Back button. A YouTube song shows its official player at full
 * width in 16:9 (the player is positioned over the slot; see YouTubeStage) above SK's controls.
 */
export function NowPlayingSheet() {
  const dispatch = useDispatch();
  const track = useCurrentTrack();
  const { fullscreen, queue, index, context } = useSelector((s) => s.player);
  const liked = useSelector((s) => (track ? s.library.likedTrackIds.includes(track.id) : false));
  const playback = usePlaybackStatus();
  const { toggleLike, openAddToPlaylist } = useTrackActions();
  const close = useCallback(() => dispatch(playerActions.setFullscreen(false)), [dispatch]);

  if (!track) return null;
  const showVideo = playback.trackId === track.id && playback.playbackType === 'youtube_embed' && !['unavailable', 'stopped', 'idle'].includes(playback.status);
  const source = sourceOf(track);
  const upNext = catalogue.getTracks(queue.slice(index + 1, index + 6));

  return (
    <Modal open={fullscreen} onClose={close} title={`Now playing: ${track.title}`} variant="nowplaying" hideTitle>
      <div className="sk-nps">
        <header className="sk-nps__top" data-sheet-drag>
          <IconButton icon={ChevronDown} label="Close Now Playing" size="md" variant="ghost" onClick={close} data-autofocus />
          <p className="sk-nps__context sk-truncate">
            <span className="sk-nps__eyebrow">Playing from</span>
            <span className="sk-truncate">{context?.label ?? 'Your queue'}</span>
          </p>
          <TrackMenu track={track} size="md" />
        </header>

        <div className={`sk-nps__media ${showVideo ? 'has-video' : ''}`} data-sheet-drag>
          {showVideo ? (
            // The official YouTube player is positioned over this slot (see YouTubeStage).
            <div className="sk-nps__video" ref={setVideoSlot} data-testid="np-video-slot" />
          ) : (
            <Artwork seed={artSeed(track)} src={trackArtwork(track)} rounded="lg" className="sk-nps__art" label={`Artwork for ${source?.label ?? track.title}`} />
          )}
        </div>

        <div className="sk-nps__body">
          <div className="sk-nps__heading">
            <div className="sk-nps__titles">
              <h2 className="sk-nps__title">{track.title}</h2>
              <p className="sk-nps__artists sk-truncate">
                <ArtistLinks ids={track.artistIds} max={3} fallback={trackArtists(track)} />
              </p>
            </div>
            <IconButton icon={Heart} label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'} size="lg" active={liked} aria-pressed={liked} onClick={() => toggleLike(track.id)} />
          </div>
          <PlaybackStatusLine className="sk-nps__status" />
          <ProgressBar />
          <TransportControls size="lg" />
          <div className="sk-nps__tools">
            <IconButton
              icon={ListMusic}
              label="Open queue"
              size="md"
              onClick={() => {
                close();
                dispatch(playerActions.setQueueOpen(true));
              }}
            />
            <VolumeControl />
            <IconButton icon={ListPlus} label="Add to playlist" size="md" onClick={() => openAddToPlaylist([track.id])} />
          </div>

          <SourcePanel />

          {source?.to && (
            <p className="sk-nps__from">
              <span className="sk-subtle">{source.kind}</span>{' '}
              <Link className="sk-link" to={source.to} onClick={close}>
                {source.label}
              </Link>
              {track.year ? <span className="sk-subtle"> · {track.year}</span> : null}
            </p>
          )}

          {upNext.length > 0 && (
            <section className="sk-nps__next" aria-label="Up next">
              <h3 className="sk-nps__eyebrow">Up next</h3>
              <ol>
                {upNext.map((t, i) => (
                  <li key={`${t.id}-${i}`}>
                    <button type="button" onClick={() => dispatch(playerActions.jumpTo(index + 1 + i))} aria-label={`Play ${t.title}`}>
                      <Artwork seed={artSeed(t)} src={trackArtwork(t)} size="xs" rounded="sm" />
                      <span className="sk-nps__next-text">
                        <span className="sk-truncate">{t.title}</span>
                        <span className="sk-subtle sk-truncate">{trackArtists(t)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}
