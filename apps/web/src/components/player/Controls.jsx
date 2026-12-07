import { useDispatch, useSelector } from 'react-redux';
import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '@sk/shared';
import { IconButton } from '../ui/Button.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { usePlaybackDuration, usePlaybackPosition } from '../../hooks/usePlayback.js';
import { previousOrRestart, seek } from '../../services/playback/playbackService.js';

const REPEAT_LABEL = { off: 'Repeat is off — turn on repeat all', all: 'Repeating all — repeat this song', one: 'Repeating this song — turn repeat off' };

export function TransportControls({ size = 'md', showModes = true }) {
  const dispatch = useDispatch();
  const { isPlaying, shuffle, repeat, index } = useSelector((s) => s.player);
  const disabled = index < 0;
  const big = size === 'lg';
  return (
    <div className={`sk-transport sk-transport--${size}`}>
      {showModes && (
        <IconButton icon={Shuffle} label={shuffle ? 'Turn shuffle off' : 'Turn shuffle on'} active={shuffle} aria-pressed={shuffle} size={big ? 'lg' : 'sm'} onClick={() => dispatch(playerActions.toggleShuffle())} disabled={disabled} />
      )}
      <IconButton icon={SkipBack} label="Previous" size={big ? 'lg' : 'md'} onClick={previousOrRestart} disabled={disabled} iconSize={big ? 26 : 20} />
      <IconButton
        icon={isPlaying ? Pause : Play}
        label={isPlaying ? 'Pause' : 'Play'}
        variant={big ? 'accent' : 'solid'}
        size={big ? 'xl' : 'md'}
        iconSize={big ? 30 : 20}
        onClick={() => dispatch(playerActions.togglePlay())}
        disabled={disabled}
        className="sk-transport__main"
      />
      <IconButton icon={SkipForward} label="Next" size={big ? 'lg' : 'md'} onClick={() => dispatch(playerActions.next())} disabled={disabled} iconSize={big ? 26 : 20} />
      {showModes && (
        <IconButton
          icon={repeat === 'one' ? Repeat1 : Repeat}
          label={REPEAT_LABEL[repeat]}
          active={repeat !== 'off'}
          size={big ? 'lg' : 'sm'}
          onClick={() => dispatch(playerActions.cycleRepeat())}
          disabled={disabled}
        />
      )}
    </div>
  );
}

/** Seek bar driven by the active source's real position and duration. */
export function ProgressBar({ compact = false }) {
  const position = usePlaybackPosition();
  const duration = usePlaybackDuration();
  const pct = duration ? Math.min(100, (position / duration) * 100) : 0;
  if (compact) {
    return (
      <div className="sk-progress-line" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    );
  }
  return (
    <div className="sk-progress">
      <span className="sk-progress__time">{formatDuration(position)}</span>
      <input
        type="range"
        className="sk-range sk-progress__range"
        min={0}
        max={Math.max(1, Math.round(duration))}
        step={1}
        value={Math.round(position)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Seek"
        aria-valuetext={`${formatDuration(position)} of ${formatDuration(duration)}`}
        disabled={!duration}
        style={{ '--sk-range-fill': `${pct}%` }}
      />
      <span className="sk-progress__time">{formatDuration(duration)}</span>
    </div>
  );
}

export function VolumeControl() {
  const dispatch = useDispatch();
  const { volume, muted } = useSelector((s) => s.player);
  const level = muted ? 0 : volume;
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
  return (
    <div className="sk-volume">
      <IconButton icon={Icon} label={muted ? 'Unmute' : 'Mute'} size="sm" onClick={() => dispatch(playerActions.setMuted())} aria-pressed={muted} />
      <input
        type="range"
        className="sk-range sk-volume__range"
        min={0}
        max={100}
        value={Math.round(level * 100)}
        onChange={(e) => dispatch(playerActions.setVolume(Number(e.target.value) / 100))}
        aria-label="Volume"
        aria-valuetext={`${Math.round(level * 100)} percent`}
        style={{ '--sk-range-fill': `${level * 100}%` }}
      />
    </div>
  );
}
