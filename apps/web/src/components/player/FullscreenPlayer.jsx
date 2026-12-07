import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronDown, Heart, ListMusic, ListPlus } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button, IconButton } from '../ui/Button.jsx';
import { DemoNotice } from '../ui/Primitives.jsx';
import { Artwork, paletteFor } from '../artwork/Artwork.jsx';
import { ArtistLinks } from '../media/ArtistLinks.jsx';
import { ProgressBar, TransportControls, VolumeControl } from './Controls.jsx';
import { playerActions } from '../../features/player/playerSlice.js';
import { useCurrentTrack } from '../../hooks/usePlayback.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { catalogue } from '../../services/engine.js';
import { artSeed, sourceOf } from '../../utils/media.js';

function Credit({ label, ids }) {
  if (!ids.length) return null;
  return (
    <div className="sk-fs__credit">
      <dt>{label}</dt>
      <dd>
        <ArtistLinks ids={ids} max={4} />
      </dd>
    </div>
  );
}

export function FullscreenPlayer() {
  const dispatch = useDispatch();
  const track = useCurrentTrack();
  const { fullscreen, isPlaying, queue, index, context } = useSelector((s) => s.player);
  const liked = useSelector((s) => (track ? s.library.likedTrackIds.includes(track.id) : false));
  const toneOn = useSelector((s) => s.settings.demoTone);
  const { toggleLike, openAddToPlaylist } = useTrackActions();
  const close = useCallback(() => dispatch(playerActions.setFullscreen(false)), [dispatch]);

  if (!track) return null;
  const p = paletteFor(artSeed(track));
  const source = sourceOf(track);
  const upNext = catalogue.getTracks(queue.slice(index + 1, index + 4));

  return (
    <Modal open={fullscreen} onClose={close} title={`Now playing: ${track.title}`} variant="immersive" hideTitle>
      <div className={`sk-fs ${isPlaying ? 'is-playing' : ''}`} style={{ '--sk-fs-a': `hsl(${p.a} 70% 45%)`, '--sk-fs-b': `hsl(${p.b} 75% 35%)` }}>
        <div className="sk-fs__bg" aria-hidden="true" />
        <header className="sk-fs__top">
          <IconButton icon={ChevronDown} label="Close full-screen player" size="md" variant="soft" onClick={close} data-autofocus />
          <p className="sk-fs__context sk-truncate">
            <span className="sk-eyebrow">Playing from</span>
            <span>{context?.label ?? 'Your queue'}</span>
          </p>
          <IconButton
            icon={ListMusic}
            label="Open queue"
            size="md"
            variant="soft"
            onClick={() => {
              close();
              dispatch(playerActions.setQueueOpen(true));
            }}
          />
        </header>

        <div className="sk-fs__stage">
          <div className="sk-fs__art-wrap">
            <div className="sk-fs__halo" aria-hidden="true" />
            <Artwork seed={artSeed(track)} title={source?.label} showTitle rounded="lg" className="sk-fs__art" label={`Artwork for ${source?.label ?? track.title}`} />
            <div className="sk-fs__bars" aria-hidden="true">
              {Array.from({ length: 24 }, (_, i) => (
                <i key={i} style={{ animationDelay: `${(i * 137) % 900}ms`, animationDuration: `${700 + ((i * 53) % 500)}ms` }} />
              ))}
            </div>
          </div>

          <div className="sk-fs__panel">
            <div className="sk-fs__heading">
              <div className="sk-fs__titles">
                <h2 className="sk-fs__title">{track.title}</h2>
                <p className="sk-fs__artists">
                  <ArtistLinks ids={track.artistIds} max={4} />
                </p>
              </div>
              <IconButton icon={Heart} label={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'} size="lg" active={liked} aria-pressed={liked} onClick={() => toggleLike(track.id)} />
            </div>

            <ProgressBar duration={track.durationSec} />
            <TransportControls size="lg" />
            <div className="sk-fs__tools">
              <VolumeControl />
              <Button size="sm" variant="secondary" icon={ListPlus} onClick={() => openAddToPlaylist([track.id])}>
                Add to playlist
              </Button>
            </div>

            <dl className="sk-fs__credits">
              {source?.to && (
                <div className="sk-fs__credit">
                  <dt>{source.kind}</dt>
                  <dd>
                    <Link className="sk-link" to={source.to} onClick={close}>
                      {source.label}
                    </Link>
                    {track.year ? ` · ${track.year}` : ''}
                  </dd>
                </div>
              )}
              <Credit label="Music" ids={track.composerIds} />
              <Credit label="Lyrics" ids={track.lyricistIds} />
              <div className="sk-fs__credit">
                <dt>Language</dt>
                <dd>{catalogue.languageLabel(track.language)}</dd>
              </div>
            </dl>

            {upNext.length > 0 && (
              <div className="sk-fs__next">
                <h3 className="sk-eyebrow">Up next</h3>
                <ol>
                  {upNext.map((t, i) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => dispatch(playerActions.jumpTo(index + 1 + i))}>
                        <Artwork seed={artSeed(t)} size="xs" rounded="sm" />
                        <span className="sk-truncate">
                          {t.title} <span className="sk-subtle">· {catalogue.names(t.artistIds)[0]}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <DemoNotice compact>
              {toneOn
                ? 'You are hearing an SK demo tone generated in your browser, not the recorded song. Licensed audio arrives with Phase 3 providers.'
                : 'Playback is simulated. Turn on the demo tone in Settings to hear a generated sketch.'}
            </DemoNotice>
          </div>
        </div>
      </div>
    </Modal>
  );
}
