import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Heart, Play, Shuffle } from 'lucide-react';
import { formatTotalDuration } from '@sk/shared';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, EmptyState } from '../../components/ui/Primitives.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { totalDuration } from '../../utils/media.js';

const SORTS = [
  { id: 'recent', label: 'Recently liked' },
  { id: 'title', label: 'Title' },
  { id: 'year', label: 'Year' },
];

export default function LikedPage() {
  useDocumentTitle('Liked Songs');
  const liked = useSelector((s) => s.library.likedTrackIds);
  const { playList } = useTrackActions();
  const [sort, setSort] = useState('recent');
  const [language, setLanguage] = useState('');

  const languages = useMemo(() => [...new Set(catalogue.getTracks(liked).map((t) => t.language).filter(Boolean))], [liked]);
  const trackIds = useMemo(() => {
    let tracks = catalogue.getTracks([...liked].reverse());
    if (language) tracks = tracks.filter((t) => t.language === language);
    if (sort === 'title') tracks = [...tracks].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'year') tracks = [...tracks].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    return tracks.map((t) => t.id);
  }, [liked, sort, language]);
  const context = { type: 'liked', id: 'liked', label: 'Liked Songs' };

  return (
    <div className="sk-page">
      <header className="sk-hero sk-hero--liked">
        <div className="sk-hero__bg" aria-hidden="true" />
        <div className="sk-hero__media">
          <span className="sk-liked-art" aria-hidden="true">
            <Heart size={64} fill="currentColor" />
          </span>
        </div>
        <div className="sk-hero__body">
          <p className="sk-eyebrow">Collection</p>
          <h1 className="sk-hero__title">Liked Songs</h1>
          <div className="sk-hero__meta">
            <span>
              {liked.length} songs · {formatTotalDuration(totalDuration(liked))}
            </span>
          </div>
          <div className="sk-hero__actions">
            <Button variant="primary" icon={Play} disabled={!trackIds.length} onClick={() => playList(trackIds, 0, context)}>
              Play
            </Button>
            <Button icon={Shuffle} disabled={!trackIds.length} onClick={() => playList([...trackIds].sort(() => Math.random() - 0.5), 0, context)}>
              Shuffle
            </Button>
          </div>
        </div>
      </header>

      {liked.length ? (
        <>
          <div className="sk-search-toolbar">
            <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Filter by language">
              <Chip selected={!language} onClick={() => setLanguage('')}>
                All
              </Chip>
              {languages.map((l) => (
                <Chip key={l} selected={language === l} onClick={() => setLanguage(l)}>
                  {catalogue.languageLabel(l)}
                </Chip>
              ))}
            </div>
            <label className="sk-inline-select">
              <span className="sk-subtle">Sort</span>
              <select className="sk-select sk-select--sm" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TrackList trackIds={trackIds} context={context} label="Liked songs" />
        </>
      ) : (
        <EmptyState icon={Heart} title="Songs you like will appear here" action={<Button to="/explore">Explore music</Button>}>
          Tap the heart on any song. Likes stay on this device and shape your mixes.
        </EmptyState>
      )}
    </div>
  );
}
