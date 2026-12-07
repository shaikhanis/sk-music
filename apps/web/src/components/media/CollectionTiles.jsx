import { Link } from 'react-router-dom';
import { Armchair, CloudDrizzle, CloudRain, Dumbbell, Flame, Flower2, Globe, Heart, HeartCrack, Leaf, MoonStar, PartyPopper, Route, Sun, Target } from 'lucide-react';
import { catalogue } from '../../services/engine.js';

export const MOOD_ICONS = {
  heart: Heart,
  'cloud-drizzle': CloudDrizzle,
  sun: Sun,
  'heart-crack': HeartCrack,
  flame: Flame,
  route: Route,
  'party-popper': PartyPopper,
  dumbbell: Dumbbell,
  armchair: Armchair,
  target: Target,
  'cloud-rain': CloudRain,
  'moon-star': MoonStar,
  flower: Flower2,
  leaf: Leaf,
};

const count = (kind, id) => catalogue.collectionTracks(kind, id).length;

export function MoodTile({ mood }) {
  const Icon = MOOD_ICONS[mood.icon] ?? Heart;
  return (
    <Link to={`/explore/mood/${mood.id}`} className="sk-mood-tile" style={{ '--sk-tile-hue': mood.hue }}>
      <span className="sk-mood-tile__icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className="sk-mood-tile__label">{mood.label}</span>
      <span className="sk-mood-tile__hint">{mood.hint}</span>
    </Link>
  );
}

export function LanguageTile({ language }) {
  return (
    <Link to={`/explore/language/${language.id}`} className="sk-lang-tile">
      <span className="sk-lang-tile__script" aria-hidden="true">
        {language.id === 'international' ? <Globe size={30} /> : language.script}
      </span>
      <span className="sk-lang-tile__label">{language.label}</span>
      <span className="sk-lang-tile__count">{count('language', language.id)} songs</span>
    </Link>
  );
}

export function DecadeTile({ decade }) {
  return (
    <Link to={`/explore/decade/${decade.id}`} className={`sk-decade-tile sk-decade-tile--${decade.tone}`}>
      <span className="sk-decade-tile__num" aria-hidden="true">
        {decade.short}
      </span>
      <span className="sk-decade-tile__label">{decade.label}</span>
      <span className="sk-decade-tile__count">{count('decade', decade.id)} songs</span>
    </Link>
  );
}

export function GenreTile({ genre, index }) {
  return (
    <Link to={`/explore/genre/${genre.id}`} className="sk-genre-tile" style={{ '--sk-tile-i': index }}>
      <span className="sk-genre-tile__label">{genre.label}</span>
      <span className="sk-genre-tile__count">{count('genre', genre.id)}</span>
    </Link>
  );
}
