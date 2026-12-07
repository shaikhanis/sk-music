import { useMemo, useState } from 'react';
import { DECADES, LANGUAGES } from '@sk/shared';
import { MovieCard } from '../../components/media/Cards.jsx';
import { Chip, EmptyState } from '../../components/ui/Primitives.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

export default function MoviesPage() {
  useDocumentTitle('Movie Music');
  const [decade, setDecade] = useState('');
  const [language, setLanguage] = useState('');
  const movies = useMemo(() => catalogue.moviesWhere({ decade: decade || undefined, language: language || undefined }), [decade, language]);
  const languages = useMemo(() => new Set(catalogue.allMovies().map((m) => m.language)), []);

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Movie Music Universe</p>
        <h1 className="sk-page-head__title">Find the song from that film</h1>
        <p className="sk-muted">Browse soundtracks by decade and language. Each film links its music director, singers, lyricists and songs.</p>
      </header>
      <div className="sk-filter-stack">
        <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Filter by decade">
          <Chip selected={!decade} onClick={() => setDecade('')}>
            All decades
          </Chip>
          {DECADES.map((d) => (
            <Chip key={d.id} selected={decade === d.id} onClick={() => setDecade(d.id)}>
              {d.short}
            </Chip>
          ))}
        </div>
        <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Filter by language">
          <Chip selected={!language} onClick={() => setLanguage('')}>
            All languages
          </Chip>
          {LANGUAGES.filter((l) => languages.has(l.id)).map((l) => (
            <Chip key={l.id} selected={language === l.id} onClick={() => setLanguage(l.id)}>
              {l.label}
            </Chip>
          ))}
        </div>
      </div>
      <p className="sk-muted" aria-live="polite">
        {movies.length} film{movies.length === 1 ? '' : 's'}
      </p>
      {movies.length ? (
        <div className="sk-grid-cards sk-grid-cards--posters">
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} subtitle={`${m.year} · ${catalogue.names(m.composerIds).slice(0, 2).join(', ') || 'Soundtrack'}`} />
          ))}
        </div>
      ) : (
        <EmptyState title="No films for this combination">The demo catalogue has no soundtracks for that decade and language yet.</EmptyState>
      )}
    </div>
  );
}
