import { BadgeCheck, Clock3, RotateCcw, SkipForward } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { usePlaybackStatus } from '../../hooks/usePlayback.js';
import { retryPlayback } from '../../services/playback/playbackService.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { catalogue } from '../../services/engine.js';
import { isPreviewSource } from '../../utils/media.js';

/** Only the labels that matter to a listener. YouTube songs carry no label in lists or the player. */
const LABELS = {
  direct_audio: { text: 'Ad-free', title: 'Full song, free and ad-free', icon: BadgeCheck },
  preview: { text: 'Preview', title: '30-second preview', icon: Clock3 },
};

/** Small, quiet tag: "Ad-free" or "Preview". */
export function SourceBadge({ playbackType, preview = false, className = '' }) {
  const label = LABELS[preview ? 'preview' : playbackType];
  if (!label) return null;
  const Icon = label.icon;
  return (
    <span className={`sk-source-badge sk-source-badge--${preview ? 'preview' : playbackType} ${className}`} title={label.title}>
      <Icon size={12} aria-hidden="true" />
      {label.text}
    </span>
  );
}

/** The YouTube mark, used only in a song's details. */
export function YouTubeMark({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="sk-yt-mark">
      <path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.4-1.6.5-4.8.5-4.8s0-3.2-.5-4.8ZM9.7 15.1V8.9l5.8 3.1-5.8 3.1Z" />
    </svg>
  );
}

const BUSY = new Set(['resolving', 'loading', 'buffering']);

/** "Try another version" and "Skip": what a listener can do when a song won't play. */
export function UnavailableActions({ compact = false }) {
  const dispatch = useDispatch();
  return (
    <span className={`sk-unavailable-actions ${compact ? 'is-compact' : ''}`}>
      <button type="button" className="sk-pill-btn" onClick={retryPlayback}>
        <RotateCcw size={14} aria-hidden="true" /> Try another version
      </button>
      <button type="button" className="sk-pill-btn" onClick={() => dispatch(playerActions.next())}>
        <SkipForward size={14} aria-hidden="true" /> Skip
      </button>
    </span>
  );
}

/** One calm line describing what the player is doing when it is not simply playing. */
export function PlaybackStatusLine({ compact = false, className = '', actions = !compact }) {
  const { status, needsGesture, playbackType, sourceId } = usePlaybackStatus();
  let content = null;
  if (status === 'unavailable') {
    content = (
      <>
        <span className="sk-truncate">This song can’t be played right now</span>
        {actions && <UnavailableActions />}
      </>
    );
  } else if (needsGesture) {
    content = <span className="sk-truncate">{playbackType === 'youtube_embed' ? 'Tap ▶ on the video to start' : 'Tap play to start'}</span>;
  } else if (status === 'resolving') {
    content = (
      <>
        <span className="sk-finding-dot" aria-hidden="true" />
        <span className="sk-truncate">Finding song…</span>
      </>
    );
  } else if (BUSY.has(status)) {
    content = (
      <>
        <span className="sk-finding-dot" aria-hidden="true" />
        <span className="sk-truncate">Loading…</span>
      </>
    );
  } else if (isPreviewSource(sourceId)) {
    content = <SourceBadge preview />;
  }
  return (
    <span className={`sk-playback-status ${status === 'unavailable' ? 'is-unavailable' : ''} ${compact ? 'is-compact' : ''} ${className}`} role="status" aria-live="polite">
      {content}
    </span>
  );
}

/** Where the song plays from, and its licence when it has one (Now Playing → details). */
export function SourcePanel() {
  const playback = usePlaybackStatus();
  const source = playback.sourceId ? catalogue.getTrack(playback.sourceId) : null;
  if (playback.status === 'unavailable' || !source) return null;
  const { rights } = source;
  const isYouTube = source.playbackType === 'youtube_embed';
  const preview = Boolean(source.isPreview);
  return (
    <aside className="sk-source-panel" aria-label="Song details">
      <p className="sk-source-panel__title">
        {isYouTube ? (
          <>
            <YouTubeMark /> Playing from YouTube
          </>
        ) : preview ? (
          <>
            <SourceBadge preview /> 30-second preview
          </>
        ) : (
          <>
            <SourceBadge playbackType="direct_audio" /> Free full song
          </>
        )}
      </p>
      {!isYouTube && !preview && rights?.license && (
        <p className="sk-source-panel__text sk-subtle">
          {rights.attribution ? `${rights.attribution}. ` : ''}
          {rights.licenseUrl ? (
            <a className="sk-link" href={rights.licenseUrl} target="_blank" rel="noopener noreferrer">
              {rights.license}
            </a>
          ) : (
            rights.license
          )}
        </p>
      )}
    </aside>
  );
}
