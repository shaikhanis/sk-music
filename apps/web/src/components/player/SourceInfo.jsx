import { AlertCircle, BadgeCheck, Clock3, ExternalLink, Loader2, MonitorPlay, Play, RotateCcw } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { usePlaybackStatus } from '../../hooks/usePlayback.js';
import { playPreviewInstead, retryPlayback } from '../../services/playback/playbackService.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { catalogue } from '../../services/engine.js';
import { youtubeSearchUrl } from '../../utils/media.js';

const LABELS = {
  youtube_embed: { text: 'Plays with ads (YouTube)', title: 'Full song in the official YouTube player. YouTube may show its ads.', icon: MonitorPlay },
  direct_audio: { text: 'Ad-free', title: 'Full-length licensed audio, streamed with permission, no ads', icon: BadgeCheck },
  preview: { text: '30s preview', title: 'Apple’s 30-second preview of this recording, not the full song', icon: Clock3 },
};


/** Subtle indicator of where the sound comes from. */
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

const STATUS_TEXT = {
  resolving: 'Finding an authorised recording…',
  loading: 'Loading…',
  buffering: 'Buffering…',
};

/** "Full song playback unavailable. Play 30-second preview?" with the answer as a button. */
function PreviewOffer({ compact = false, className = '', trackId = null }) {
  const youtube = youtubeSearchUrl(trackId ? catalogue.getTrack(trackId) : null);
  return (
    <span className={`sk-playback-status sk-preview-offer is-unavailable ${compact ? 'is-compact' : ''} ${className}`}>
      <span role="status" aria-live="polite" className="sk-truncate">
        <Clock3 size={compact ? 12 : 14} aria-hidden="true" /> <strong>Full song playback unavailable.</strong>
        {!compact && ' Play 30-second preview?'}
      </span>
      <button type="button" className="sk-preview-offer__button" onClick={playPreviewInstead}>
        <Play size={12} aria-hidden="true" /> {compact ? 'Play 30-second preview' : 'Play preview'}
      </button>
      {youtube && (
        <a className="sk-preview-offer__button" href={youtube} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={12} aria-hidden="true" /> Full song on YouTube
        </a>
      )}
    </span>
  );
}

/** One line describing what the player is doing when it is not simply playing. */
export function PlaybackStatusLine({ compact = false, className = '' }) {
  const { status, message, needsGesture, playbackType, reason, trackId } = usePlaybackStatus();
  if (status === 'unavailable' && reason === 'preview_offer') return <PreviewOffer compact={compact} className={className} trackId={trackId} />;
  let content = null;
  if (status === 'unavailable') {
    content = (
      <>
        <AlertCircle size={compact ? 12 : 14} aria-hidden="true" />
        <span className="sk-truncate">
          <strong>Playback unavailable</strong>
          {!compact && message ? ` — ${message}` : ''}
        </span>
      </>
    );
  } else if (needsGesture) {
    content = <span className="sk-truncate">{playbackType === 'youtube_embed' ? 'Tap ▶ on the video to start' : 'Press play to start the recording.'}</span>;
  } else if (STATUS_TEXT[status]) {
    content = (
      <>
        <Loader2 size={compact ? 12 : 14} className="sk-spin" aria-hidden="true" />
        <span className="sk-truncate">{STATUS_TEXT[status]}</span>
      </>
    );
  }
  return (
    <span className={`sk-playback-status ${status === 'unavailable' ? 'is-unavailable' : ''} ${compact ? 'is-compact' : ''} ${className}`} role="status" aria-live="polite" title={status === 'unavailable' ? message ?? undefined : undefined}>
      {content}
    </span>
  );
}

/** Source, licence and attribution for the playing recording (full-screen player). */
export function SourcePanel() {
  const playback = usePlaybackStatus();
  const dispatch = useDispatch();
  const source = playback.sourceId ? catalogue.getTrack(playback.sourceId) : null;
  const youtube = youtubeSearchUrl(playback.trackId ? catalogue.getTrack(playback.trackId) : null);
  const youtubeLink = youtube && (
    <a className="sk-source-panel__retry" href={youtube} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={14} aria-hidden="true" /> Full song on YouTube
    </a>
  );

  if (playback.status === 'unavailable' && playback.reason === 'preview_offer') {
    return (
      <aside className="sk-source-panel is-unavailable" aria-label="Playback source">
        <p className="sk-source-panel__title">
          <Clock3 size={16} aria-hidden="true" /> Full song playback unavailable
        </p>
        <p className="sk-source-panel__text">SK found no authorised full-length recording of this song. Apple has a 30-second preview of the same recording. Play the preview?</p>
        <div className="sk-source-panel__actions">
          <button type="button" className="sk-source-panel__retry" onClick={playPreviewInstead}>
            <Play size={14} aria-hidden="true" /> Play 30-second preview
          </button>
          <button
            type="button"
            className="sk-source-panel__retry"
            onClick={() => {
              dispatch(settingsActions.updateSettings({ autoPreview: true }));
              playPreviewInstead();
            }}
          >
            Always play previews when the full song isn’t available
          </button>
          {youtubeLink}
        </div>
        <p className="sk-source-panel__text sk-subtle">SK never plays a different recording in place of the one you chose.</p>
      </aside>
    );
  }

  if (playback.status === 'unavailable') {
    return (
      <aside className="sk-source-panel is-unavailable" aria-label="Playback source">
        <p className="sk-source-panel__title">
          <AlertCircle size={16} aria-hidden="true" /> Playback unavailable
        </p>
        <p className="sk-source-panel__text">{playback.message}</p>
        <p className="sk-source-panel__text sk-subtle">SK never plays a different recording in place of the one you chose.</p>
        <div className="sk-source-panel__actions">
          <button type="button" className="sk-source-panel__retry" onClick={retryPlayback}>
            <RotateCcw size={14} aria-hidden="true" /> Try again
          </button>
          {youtubeLink}
        </div>
      </aside>
    );
  }
  if (!source) return null;
  const { rights } = source;
  return (
    <aside className="sk-source-panel" aria-label="Playback source">
      <p className="sk-source-panel__title">
        <SourceBadge playbackType={source.playbackType} preview={Boolean(source.isPreview)} />
        {source.playbackType === 'youtube_embed' ? 'Official YouTube player' : source.isPreview ? '30-second preview from Apple Music' : source.provider === 'archive' ? 'Full-length free release (Creative Commons)' : 'Licensed direct audio'}
      </p>
      <p className="sk-source-panel__text">{rights.attribution}</p>
      <p className="sk-source-panel__text sk-subtle">
        {rights.licenseUrl ? (
          <a className="sk-link" href={rights.licenseUrl} target="_blank" rel="noopener noreferrer">
            {rights.license}
          </a>
        ) : (
          rights.license
        )}
        {rights.sourceUrl && (
          <>
            {' · '}
            <a className="sk-link" href={rights.sourceUrl} target="_blank" rel="noopener noreferrer">
              {source.provider === 'youtube' ? 'Open on YouTube' : source.provider === 'itunes' ? 'Listen to the full song on Apple Music' : source.provider === 'archive' ? 'Open on the Internet Archive' : 'Open on Jamendo'}
            </a>
          </>
        )}
      </p>
      {playback.why && <p className="sk-source-panel__text sk-subtle">Why this recording: {playback.why}</p>}
    </aside>
  );
}
