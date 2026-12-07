import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Copy, Play, Shuffle } from 'lucide-react';
import { formatTotalDuration } from '@sk/shared';
import { Artwork, paletteFor } from '../../components/artwork/Artwork.jsx';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DemoNotice } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { engine } from '../../services/engine.js';
import { totalDuration } from '../../utils/media.js';
import NotFoundPage from '../system/NotFoundPage.jsx';

/** Generated "Made For You" mix. Recomputed locally from likes, follows and consented history. */
export default function MixPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { likedTrackIds, history, followedArtistIds } = useSelector((s) => s.library);
  const { preferredLanguages, personalised } = useSelector((s) => s.settings);
  const { playList } = useTrackActions();
  const mix = useMemo(
    () =>
      engine.recommend
        .madeForYou(personalised ? { likedIds: likedTrackIds, historyIds: history.map((h) => h.trackId), followedArtistIds, preferredLanguages } : {})
        .find((m) => m.id === id),
    [id, likedTrackIds, history, followedArtistIds, preferredLanguages, personalised],
  );
  useDocumentTitle(mix?.title ?? 'Mix');
  if (!mix) return <NotFoundPage title="This mix has changed" message="Mixes refresh as your likes and follows change. Find today’s mixes on the Home page." />;

  const p = paletteFor(mix.seed);
  const context = { type: 'mix', id: mix.id, label: mix.title };
  return (
    <div className="sk-page">
      <header className="sk-hero" style={{ '--sk-hero-a': `hsl(${p.a} 70% 50%)`, '--sk-hero-b': `hsl(${p.b} 70% 40%)` }}>
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <Artwork seed={mix.seed} title={mix.title} showTitle rounded="lg" />
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">Made for you</p>
          <h1 className="sk-hero__title">{mix.title}</h1>
          <p className="sk-hero__desc">{mix.subtitle}</p>
          <div className="sk-hero__meta">
            <span>
              {mix.trackIds.length} songs · {formatTotalDuration(totalDuration(mix.trackIds))}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} onClick={() => playList(mix.trackIds, 0, context)}>
              Play
            </Button>
            <Button icon={Shuffle} onClick={() => playList([...mix.trackIds].sort(() => Math.random() - 0.5), 0, context)}>
              Shuffle
            </Button>
            <Button
              variant="ghost"
              icon={Copy}
              onClick={() => {
                dispatch(libraryActions.createPlaylist({ name: mix.title, description: mix.subtitle, trackIds: mix.trackIds }));
                dispatch(showToast(`Saved “${mix.title}” to your library`, 'success'));
              }}
            >
              Save as playlist
            </Button>
          </div>
        </div>
      </header>
      <Section id="mix-tracks" title="Songs">
        <TrackList trackIds={mix.trackIds} context={context} label={`${mix.title} songs`} />
      </Section>
      <DemoNotice compact>Mixes are computed on this device from what you liked, followed and (if allowed) played. Guests’ listening data never leaves the browser; signed-in listeners’ history is stored in their account and can be cleared in Privacy settings.</DemoNotice>
    </div>
  );
}
