import { Clapperboard, MicVocal, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DECADES, GENRES, LANGUAGES, MOODS } from '@sk/shared';
import { DecadeTile, GenreTile, LanguageTile, MoodTile } from '../../components/media/CollectionTiles.jsx';
import { MediaCard } from '../../components/media/Cards.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { catalogue } from '../../services/engine.js';

const DOORS = [
  { to: '/artists', icon: MicVocal, title: 'Singer Universe', text: 'Legends and new voices, with timelines and collaborations.' },
  { to: '/movies', icon: Clapperboard, title: 'Movie Music Universe', text: 'Soundtracks by film, year, composer and cast.' },
  { to: '/mood', icon: SlidersHorizontal, title: 'Smart Mood Engine', text: 'Pick mood, language, energy, era and duration.' },
];

export default function ExplorePage() {
  useDocumentTitle('Explore');
  const stats = catalogue.stats();
  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Explore</p>
        <h1 className="sk-page-head__title">Every way into music</h1>
        <p className="sk-muted">
          {stats.tracks} songs · {stats.artists} performers · {stats.movies} films · {stats.languages} languages in the demo catalogue.
        </p>
      </header>

      <div className="sk-doors">
        {DOORS.map(({ to, icon: Icon, title, text }) => (
          <Link key={to} to={to} className="sk-door">
            <span className="sk-door__icon" aria-hidden="true">
              <Icon size={24} />
            </span>
            <span className="sk-door__title">{title}</span>
            <span className="sk-door__text">{text}</span>
          </Link>
        ))}
      </div>

      <Section id="ex-moods" title="Moods">
        <div className="sk-moods">
          {MOODS.map((m) => (
            <MoodTile key={m.id} mood={m} />
          ))}
        </div>
      </Section>
      <Section id="ex-decades" title="Decades">
        <div className="sk-decades">
          {DECADES.map((d) => (
            <DecadeTile key={d.id} decade={d} />
          ))}
        </div>
      </Section>
      <Section id="ex-languages" title="Languages">
        <div className="sk-langs">
          {LANGUAGES.map((l) => (
            <LanguageTile key={l.id} language={l} />
          ))}
        </div>
      </Section>
      <Section id="ex-genres" title="Genres">
        <div className="sk-genres">
          {GENRES.map((g, i) => (
            <GenreTile key={g.id} genre={g} index={i} />
          ))}
        </div>
      </Section>
      <Section id="ex-editorial" title="SK editorial playlists">
        <div className="sk-grid-cards">
          {catalogue.allPlaylists().map((p) => (
            <MediaCard key={p.id} to={`/playlist/${p.id}`} seed={p.id} title={p.title} subtitle={p.description} trackIds={p.trackIds} context={{ type: 'playlist', id: p.id, label: p.title }} showArtTitle />
          ))}
        </div>
      </Section>
    </div>
  );
}
