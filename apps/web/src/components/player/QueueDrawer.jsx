import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowDown, ArrowUp, History, ListMusic, Sparkles, X } from 'lucide-react';
import { formatDuration } from '@sk/shared';
import { Modal } from '../ui/Modal.jsx';
import { Button, IconButton } from '../ui/Button.jsx';
import { EmptyState } from '../ui/Primitives.jsx';
import { Artwork } from '../artwork/Artwork.jsx';
import { Equalizer } from '../media/TrackList.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { catalogue } from '../../services/engine.js';
import { artSeed, trackArtwork } from '../../utils/media.js';

function QueueItem({ track, position, current, isPlaying, canUp, canDown, suggested = false }) {
  const dispatch = useDispatch();
  return (
    <li className={`sk-queue-item ${current ? 'is-current' : ''}`}>
      <button type="button" className="sk-queue-item__main" onClick={() => dispatch(playerActions.jumpTo(position))} aria-label={`Play ${track.title}`}>
        <Artwork seed={artSeed(track)} src={trackArtwork(track)} size="xs" rounded="sm" />
        <span className="sk-queue-item__titles">
          <span className="sk-queue-item__title sk-truncate">{track.title}</span>
          <span className="sk-queue-item__sub sk-truncate">
            {suggested && (
              <span className="sk-queue-item__pick">
                <Sparkles size={11} aria-hidden="true" /> Picked by SK ·{' '}
              </span>
            )}
            {catalogue.names(track.artistIds).join(', ') || track.artist}
          </span>
        </span>
        {current ? <Equalizer playing={isPlaying} /> : <span className="sk-queue-item__dur">{formatDuration(track.durationSec)}</span>}
      </button>
      {!current && (
        <div className="sk-queue-item__actions">
          <IconButton icon={ArrowUp} label={`Move ${track.title} up`} size="sm" disabled={!canUp} onClick={() => dispatch(playerActions.moveInQueue({ from: position, to: position - 1 }))} />
          <IconButton icon={ArrowDown} label={`Move ${track.title} down`} size="sm" disabled={!canDown} onClick={() => dispatch(playerActions.moveInQueue({ from: position, to: position + 1 }))} />
          <IconButton icon={X} label={`Remove ${track.title} from queue`} size="sm" onClick={() => dispatch(playerActions.removeFromQueue(position))} />
        </div>
      )}
    </li>
  );
}

export function QueueDrawer() {
  const dispatch = useDispatch();
  const { queue, index, queueOpen, isPlaying, context, suggestedIds = [] } = useSelector((s) => s.player);
  const keepsPlaying = useSelector((s) => s.settings.autoplay && s.settings.smartContinue !== false);
  const close = useCallback(() => dispatch(playerActions.setQueueOpen(false)), [dispatch]);
  const current = catalogue.getTrack(queue[index]);
  const upcoming = queue.slice(index + 1);

  return (
    <Modal open={queueOpen} onClose={close} title="Queue" description={context?.label ? `Playing from ${context.label}` : undefined} variant="drawer">
      {!current ? (
        <EmptyState icon={ListMusic} title="Your queue is empty">
          Play any song, album or mood and it will line up here.
        </EmptyState>
      ) : (
        <div className="sk-queue">
          <h3 className="sk-queue__heading">Now playing</h3>
          <ul className="sk-queue__list">
            <QueueItem track={current} position={index} current isPlaying={isPlaying} />
          </ul>
          <div className="sk-queue__row">
            <h3 className="sk-queue__heading">Next up · {upcoming.length}</h3>
            {upcoming.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => dispatch(playerActions.clearUpcoming())}>
                Clear
              </Button>
            )}
          </div>
          {upcoming.length ? (
            <ol className="sk-queue__list">
              {upcoming.map((id, i) => {
                const position = index + 1 + i;
                const track = catalogue.getTrack(id);
                return track ? <QueueItem key={`${id}-${position}`} track={track} position={position} canUp={i > 0} canDown={i < upcoming.length - 1} suggested={suggestedIds.includes(id)} /> : null;
              })}
            </ol>
          ) : (
            <p className="sk-muted sk-queue__note">Nothing queued after this song. Use “Add to queue” from any track menu.</p>
          )}
          <p className="sk-subtle sk-queue__note">
            {keepsPlaying
              ? 'When the queue ends, SK keeps playing songs like these, picked from what you play, like and skip.'
              : 'Music stops when the queue ends. Turn on “Keep playing similar songs” in Settings › Audio to keep it going.'}
          </p>
          <Link to="/library/history" className="sk-queue__history" onClick={close}>
            <History size={16} aria-hidden="true" /> Playback history
          </Link>
        </div>
      )}
    </Modal>
  );
}
