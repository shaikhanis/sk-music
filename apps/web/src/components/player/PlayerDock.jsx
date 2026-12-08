import { useDispatch, useSelector } from 'react-redux';
import { Heart, ListMusic, Maximize2, PanelRight, Pause, Play, SkipForward } from 'lucide-react';
import { Artwork } from '../artwork/Artwork.jsx';
import { ArtistLinks } from '../media/ArtistLinks.jsx';
import { IconButton } from '../ui/Button.jsx';
import { ProgressBar, TransportControls, VolumeControl } from './Controls.jsx';
import { PlaybackStatusLine, SourceBadge } from './SourceInfo.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';
import { useCurrentTrack, usePlaybackStatus } from '../../hooks/usePlayback.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { artSeed, isPreviewSource, trackArtwork } from '../../utils/media.js';

/**
 * Persistent player. Desktop/tablet: full dock. Mobile: mini-player that opens the
 * immersive player. It lives in the app shell, so it survives route changes.
 */
export function PlayerDock() {
  const dispatch = useDispatch();
  const track = useCurrentTrack();
  const { isPlaying, queueOpen } = useSelector((s) => s.player);
  const liked = useSelector((s) => (track ? s.library.likedTrackIds.includes(track.id) : false));
  const { toggleLike } = useTrackActions();
  const playback = usePlaybackStatus();
  const sourceType = playback.trackId === track?.id && playback.status !== 'unavailable' ? playback.playbackType : null;
  const preview = sourceType === 'direct_audio' && isPreviewSource(playback.sourceId);
  const panelOpen = useSelector((s) => s.ui.nowPlayingPanel);

  // Nothing chosen yet: no empty bar taking up space on every page.
  if (!track) return null;

  const openFullscreen = () => dispatch(playerActions.setFullscreen(true));

  return (
    <div className="sk-dock" role="region" aria-label="Player">
      <ProgressBar compact />
      <div className="sk-dock__now">
        <button type="button" className="sk-dock__art" onClick={openFullscreen} aria-label={`Open full-screen player for ${track.title}`}>
          <Artwork seed={artSeed(track)} src={trackArtwork(track)} size="sm" rounded="sm" />
        </button>
        <div className="sk-dock__titles">
          <button type="button" className="sk-dock__title sk-truncate" onClick={openFullscreen}>
            {track.title}
          </button>
          <span className="sk-dock__artists sk-truncate">
            <ArtistLinks ids={track.artistIds} max={2} fallback={track.artist} />
          </span>
          <span className="sk-dock__status">
            <SourceBadge playbackType={sourceType} preview={preview} className="sk-dock__badge-inline" />
            <PlaybackStatusLine compact />
          </span>
        </div>
        <IconButton icon={Heart} label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'} size="sm" active={liked} aria-pressed={liked} onClick={() => toggleLike(track.id)} className="sk-dock__like" />
      </div>

      <div className="sk-dock__center">
        <TransportControls />
        <ProgressBar />
      </div>

      <div className="sk-dock__right">
        <SourceBadge playbackType={sourceType} preview={preview} />
        <IconButton icon={PanelRight} label={panelOpen ? 'Hide Now Playing view' : 'Show Now Playing view'} size="sm" active={panelOpen} aria-pressed={panelOpen} onClick={() => dispatch(uiActions.setNowPlayingPanel())} className="sk-dock__panel-toggle" />
        <IconButton icon={ListMusic} label={queueOpen ? 'Close queue' : 'Open queue'} size="sm" active={queueOpen} aria-pressed={queueOpen} onClick={() => dispatch(playerActions.setQueueOpen())} />
        <VolumeControl />
        <IconButton icon={Maximize2} label="Open full-screen player" size="sm" onClick={openFullscreen} />
      </div>

      <div className="sk-dock__mobile-actions">
        <IconButton icon={isPlaying ? Pause : Play} label={isPlaying ? 'Pause' : 'Play'} variant="solid" size="md" onClick={() => dispatch(playerActions.togglePlay())} />
        <IconButton icon={SkipForward} label="Next" size="md" onClick={() => dispatch(playerActions.next())} />
      </div>
    </div>
  );
}
