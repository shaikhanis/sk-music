import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Globe, ListPlus, Play, Shuffle } from 'lucide-react';
import { formatTotalDuration, getTaxonomyItem, LANGUAGES } from '@sk/shared';
import { TrackList } from '../../components/media/TrackList.jsx';
import { ArtistCard, MovieCard } from '../../components/media/Cards.jsx';
import { MOOD_ICONS } from '../../components/media/CollectionTiles.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, EmptyState } from '../../components/ui/Primitives.jsx';
import { Carousel } from '../../components/ui/Carousel.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';
import { totalDuration } from '../../utils/media.js';
import NotFoundPage from '../system/NotFoundPage.jsx';

const KIND_LABEL = { mood: 'Mood', language: 'Language', genre: 'Genre', decade: 'Decade' };

export default function CollectionPage() {
  const { kind, id } = useParams();
  const item = getTaxonomyItem(kind, id);
  const { playList, openAddToPlaylist } = useTrackActions();
  const [lang, setLang] = useState('');
  useDocumentTitle(item?.label ?? 'Collection');

  const all = useMemo(() => (item ? catalogue.collectionTracks(kind, id) : []), [item, kind, id]);
  const trackIds = useMemo(() => all.filter((t) => !lang || t.language === lang).map((t) => t.id), [all, lang]);
  const languages = useMemo(() => [...new Set(all.map((t) => t.language).filter(Boolean))], [all]);
  const artists = useMemo(() => {
    const counts = new Map();
    all.forEach((t) => t.artistIds.forEach((a) => counts.set(a, (counts.get(a) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([a]) => catalogue.getArtist(a));
  }, [all]);
  const movies = useMemo(() => catalogue.getMovies([...new Set(all.map((t) => t.movieId).filter(Boolean))]).slice(0, 12), [all]);

  if (!item) return <NotFoundPage title="This collection does not exist" message="Try Explore to browse every mood, language, decade and genre." />;

  const Icon = kind === 'mood' ? MOOD_ICONS[item.icon] : kind === 'language' && id === 'international' ? Globe : null;
  const context = { type: kind, id, label: item.label };

  return (
    <div className="sk-page">
      <header className={`sk-collection-hero sk-collection-hero--${kind} ${kind === 'decade' ? `sk-decade-tile--${item.tone}` : ''}`} style={{ '--sk-tile-hue': item.hue ?? 260 }}>
        <p className="sk-eyebrow">{KIND_LABEL[kind]}</p>
        <h1 className="sk-collection-hero__title">
          {Icon && <Icon size={36} aria-hidden="true" />}
          {kind === 'language' && id !== 'international' && <span className="sk-collection-hero__script">{item.script}</span>}
          {item.label}
        </h1>
        {item.hint && <p className="sk-collection-hero__hint">{item.hint}</p>}
        <p className="sk-collection-hero__meta">
          {all.length} songs · {formatTotalDuration(totalDuration(all.map((t) => t.id)))}
        </p>
        <div className="sk-hero__actions">
          <Button variant="primary" icon={Play} onClick={() => playList(trackIds, 0, context)} disabled={!trackIds.length}>
            Play
          </Button>
          <Button icon={Shuffle} onClick={() => playList([...trackIds].sort(() => Math.random() - 0.5), 0, context)} disabled={!trackIds.length}>
            Shuffle
          </Button>
          <Button variant="ghost" icon={ListPlus} onClick={() => openAddToPlaylist(trackIds.slice(0, 50))} disabled={!trackIds.length}>
            Save to playlist
          </Button>
        </div>
      </header>

      {all.length === 0 ? (
        <EmptyState title={`No ${item.label} songs in the demo catalogue yet`}>Try Search: official YouTube uploads and licensed audio can still be found there.</EmptyState>
      ) : (
        <>
          {kind !== 'language' && languages.length > 1 && (
            <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Filter by language">
              <Chip selected={!lang} onClick={() => setLang('')}>
                All languages
              </Chip>
              {LANGUAGES.filter((l) => languages.includes(l.id)).map((l) => (
                <Chip key={l.id} selected={lang === l.id} onClick={() => setLang(l.id)}>
                  {l.label}
                </Chip>
              ))}
            </div>
          )}
          <Section id="col-tracks" title="Songs">
            <TrackList trackIds={trackIds} context={context} label={`${item.label} songs`} />
          </Section>
          {artists.length > 0 && (
            <Section id="col-artists" title="Voices of this collection">
              <Carousel label="Artists" itemWidth="var(--sk-card-w-artist, 150px)">
                {artists.map((a) => (
                  <ArtistCard key={a.id} artist={a} />
                ))}
              </Carousel>
            </Section>
          )}
          {movies.length > 0 && (
            <Section id="col-movies" title="From these films">
              <Carousel label="Films" itemWidth="var(--sk-card-w-poster, 160px)">
                {movies.map((m) => (
                  <MovieCard key={m.id} movie={m} />
                ))}
              </Carousel>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
