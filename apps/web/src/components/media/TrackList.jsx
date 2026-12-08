import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Heart, Pause, Play } from 'lucide-react';
import { formatDuration } from '@sk/shared';
import { Artwork } from '../artwork/Artwork.jsx';
import { ArtistLinks } from './ArtistLinks.jsx';
import { TrackMenu } from './TrackMenu.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { selectCurrentTrackId } from '../../features/player/playerSlice.js';
import { catalogue } from '../../services/engine.js';
import { artSeed, sourceOf, trackArtwork } from '../../utils/media.js';
import { SourceBadge } from '../player/SourceInfo.jsx';

/**
 * Where this song's sound comes from: its own source, or the one SK resolved for it this session
 * ("Ad-free", "Plays with ads (YouTube)", "30s preview"). Unresolved catalogue songs show nothing.
 */
function TrackSourceBadge({ track }) {
  const resolvedId = useSelector((state) => (state.streams.resolutions[track.id]?.status === 'resolved' ? state.streams.resolutions[track.id].sourceId : null));
  const source = track.playbackType && track.playbackType !== 'none' ? track : resolvedId ? catalogue.getTrack(resolvedId) : null;
  if (!source || source.playbackType === 'none') return null;
  return <SourceBadge playbackType={source.playbackType} preview={Boolean(source.isPreview)} className="sk-track__badge" />;
}

export function Equalizer({ playing }) {
  return (
    <span className={`sk-eq ${playing ? 'is-playing' : ''}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

const TrackRow = memo(function TrackRow({ track, position, isCurrent, isPlaying, liked, showArt, showSource, numbered, onPlay, onLike, extraMenuItems, actions }) {
  const source = sourceOf(track);
  const playingHere = isCurrent && isPlaying;
  return (
    <li className={`sk-track ${isCurrent ? 'is-current' : ''}`} onDoubleClick={onPlay}>
      <div className="sk-track__lead">
        {numbered && (
          <span className="sk-track__num" aria-hidden="true">
            {isCurrent ? <Equalizer playing={isPlaying} /> : position + 1}
          </span>
        )}
        <button type="button" className="sk-track__play" onClick={onPlay} aria-label={playingHere ? `Pause ${track.title}` : `Play ${track.title}`}>
          {playingHere ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
      </div>
      <div className="sk-track__main">
        {showArt && <Artwork seed={artSeed(track)} src={trackArtwork(track)} size="sm" rounded="sm" />}
        <div className="sk-track__titles">
          <span className="sk-track__title sk-truncate">
            {track.title}
            {track.explicit && (
              <abbr className="sk-explicit" title="Explicit">
                E
              </abbr>
            )}
          </span>
          <span className="sk-track__artists sk-truncate">
            <TrackSourceBadge track={track} /> <ArtistLinks ids={track.artistIds} fallback={track.artist} />
          </span>
        </div>
      </div>
      {showSource && (
        <div className="sk-track__source sk-truncate">
          {source?.to ? (
            <Link className="sk-link" to={source.to}>
              {source.label}
            </Link>
          ) : (
            <span>{source?.label}</span>
          )}
          {track.year && <span className="sk-track__year"> · {track.year}</span>}
        </div>
      )}
      <div className="sk-track__end">
        <button type="button" className={`sk-track__like ${liked ? 'is-liked' : ''}`} onClick={onLike} aria-pressed={liked} aria-label={liked ? `Remove ${track.title} from Liked Songs` : `Save ${track.title} to Liked Songs`}>
          <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <span className="sk-track__dur">{formatDuration(track.durationSec)}</span>
        {actions}
        <TrackMenu track={track} extraItems={extraMenuItems} />
      </div>
    </li>
  );
});

/**
 * Track list used across the app. `context` identifies where playback started (queue label,
 * now-playing highlight). `renderActions` and `menuItems` let pages add edit controls.
 */
export function TrackList({ trackIds, context, numbered = true, showArt = true, showSource = true, renderActions, menuItems, label = 'Tracks' }) {
  const currentId = useSelector(selectCurrentTrackId);
  const isPlaying = useSelector((s) => s.player.isPlaying);
  const liked = useSelector((s) => s.library.likedTrackIds);
  const { playOrToggle, toggleLike } = useTrackActions();
  const tracks = catalogue.getTracks(trackIds);

  return (
    <ol className={`sk-tracklist ${showSource ? 'has-source' : ''}`} aria-label={label}>
      {tracks.map((track, i) => (
        <TrackRow
          key={`${track.id}-${i}`}
          track={track}
          position={i}
          isCurrent={currentId === track.id}
          isPlaying={isPlaying}
          liked={liked.includes(track.id)}
          showArt={showArt}
          showSource={showSource}
          numbered={numbered}
          onPlay={() => playOrToggle(tracks.map((t) => t.id), i, context)}
          onLike={() => toggleLike(track.id)}
          extraMenuItems={menuItems?.(track, i)}
          actions={renderActions?.(track, i)}
        />
      ))}
    </ol>
  );
}
