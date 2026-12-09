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
import { artSeed, isPreviewSource, trackArtists, trackArtwork } from '../../utils/media.js';

/**
 * Persistent player in the app shell (it survives route changes).
 * Phones: a compact mini player pinned above the tab bar: artwork, title, artist, play/pause and
 * next; tapping it opens the Now Playing sheet. Tablets and desktops: the full dock.
 */
export function PlayerDock() {
  const dispatch = useDispatch();
  const track = useCurrentTrack();
  const { isPlaying, queueOpen } = useSelector((s) => s.player);
  const liked = useSelector((s) => (track ? s.library.likedTrackIds.includes(track.id) : false));
  const { toggleLike } = useTrackActions();
  const playback = usePlaybackStatus();
  const panelOpen = useSelector((s) => s.ui.nowPlayingPanel);

  // Nothing chosen yet: no empty bar taking up space.
  if (!track) return null;

  const current = playback.trackId === track.id;
  const sourceType = current && playback.status !== 'unavailable' ? playback.playbackType : null;
  const preview = sourceType === 'direct_audio' && isPreviewSource(playback.sourceId);
  const busy = current && ['resolving', 'loading', 'buffering'].includes(playback.status);
  const openSheet = () => dispatch(playerActions.setFullscreen(true));

  return (
    <div className={`sk-dock ${busy ? 'is-busy' : ''}`} role="region" aria-label="Player">
      <ProgressBar compact />
      <div className="sk-dock__now">
        <button type="button" className="sk-dock__open" onClick={openSheet} aria-label={`Open Now Playing: ${track.title}`}>
          <Artwork seed={artSeed(track)} src={trackArtwork(track)} size="sm" rounded="sm" />
        </button>
        <div className="sk-dock__titles">
          <button type="button" className="sk-dock__title sk-truncate" onClick={openSheet} tabIndex={-1} aria-hidden="true">
            {track.title}
          </button>
          <span className="sk-dock__artists sk-truncate">
            {busy || (current && playback.status === 'unavailable') ? (
              <PlaybackStatusLine compact />
            ) : (
              <>
                {(preview || sourceType === 'direct_audio') && <SourceBadge playbackType={sourceType} preview={preview} className="sk-dock__badge" />}
                <ArtistLinks ids={track.artistIds} max={2} fallback={trackArtists(track)} />
              </>
            )}
          </span>
        </div>
        <IconButton icon={Heart} label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'} size="sm" active={liked} aria-pressed={liked} onClick={() => toggleLike(track.id)} className="sk-dock__like" />
      </div>

      <div className="sk-dock__center">
        <TransportControls />
        <ProgressBar />
      </div>

      <div className="sk-dock__right">
        <IconButton icon={PanelRight} label={panelOpen ? 'Hide Now Playing view' : 'Show Now Playing view'} size="sm" active={panelOpen} aria-pressed={panelOpen} onClick={() => dispatch(uiActions.setNowPlayingPanel())} className="sk-dock__panel-toggle" />
        <IconButton icon={ListMusic} label={queueOpen ? 'Close queue' : 'Open queue'} size="sm" active={queueOpen} aria-pressed={queueOpen} onClick={() => dispatch(playerActions.setQueueOpen())} />
        <VolumeControl />
        <IconButton icon={Maximize2} label="Open Now Playing" size="sm" onClick={openSheet} />
      </div>

      <div className="sk-dock__mobile-actions">
        <IconButton icon={isPlaying ? Pause : Play} label={isPlaying ? 'Pause' : 'Play'} variant="ghost" size="md" iconSize={24} onClick={() => dispatch(playerActions.togglePlay())} className="sk-dock__toggle" />
        <IconButton icon={SkipForward} label="Next" size="md" iconSize={22} onClick={() => dispatch(playerActions.next())} />
      </div>
    </div>
  );
}
