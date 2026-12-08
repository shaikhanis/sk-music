import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Pause, Play } from 'lucide-react';
import { Artwork, ArtistPortrait, MoviePoster } from '../artwork/Artwork.jsx';
import { useTrackActions } from '../../hooks/useTrackActions.js';

/** Round play button that sits on a card; toggles if this context is already playing. */
export function CardPlayButton({ trackIds, context, label }) {
  const { playOrToggle } = useTrackActions();
  const active = useSelector((s) => s.player.isPlaying && s.player.context?.type === context?.type && s.player.context?.id === context?.id);
  return (
    <button
      type="button"
      className={`sk-card-play ${active ? 'is-active' : ''}`}
      aria-label={active ? `Pause ${label}` : `Play ${label}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        playOrToggle(trackIds, 0, context);
      }}
    >
      {active ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
    </button>
  );
}

/** Square card for albums, playlists and mixes. */
export function MediaCard({ to, seed, src = null, cover = null, title, subtitle, trackIds, context, badge, showArtTitle = false }) {
  return (
    <article className="sk-media-card">
      <Link to={to} className="sk-media-card__link">
        <div className="sk-media-card__art">
          {cover ?? <Artwork seed={seed} src={src} title={title} showTitle={showArtTitle && !src} />}
          {badge && <span className="sk-media-card__badge">{badge}</span>}
        </div>
        <h3 className="sk-media-card__title sk-truncate">{title}</h3>
        {subtitle && <p className="sk-media-card__sub">{subtitle}</p>}
      </Link>
      {trackIds?.length > 0 && (
        <div className="sk-media-card__overlay">
          <CardPlayButton trackIds={trackIds} context={context} label={title} />
        </div>
      )}
    </article>
  );
}

export function ArtistCard({ artist, subtitle, to = null, photo = undefined }) {
  return (
    <article className="sk-artist-card">
      <Link to={to ?? `/artist/${artist.id}`} className="sk-artist-card__link">
        <ArtistPortrait id={artist.id} name={artist.name} src={photo === undefined ? artist.photo ?? null : photo} />
        <h3 className="sk-artist-card__name sk-truncate">{artist.name}</h3>
        <p className="sk-artist-card__sub sk-truncate">{subtitle ?? `${artist.trackIds?.length ?? 0} songs`}</p>
      </Link>
    </article>
  );
}

export function MovieCard({ movie, subtitle }) {
  return (
    <article className="sk-movie-card">
      <Link to={`/movie/${movie.id}`} className="sk-movie-card__link" aria-label={`${movie.title} (${movie.year})`}>
        <MoviePoster movie={movie} />
      </Link>
      <div className="sk-movie-card__meta">
        <h3 className="sk-movie-card__title sk-truncate">{movie.title}</h3>
        <p className="sk-movie-card__sub sk-truncate">{subtitle ?? movie.year}</p>
      </div>
      <CardPlayButton trackIds={movie.trackIds} context={{ type: 'movie', id: movie.id, label: movie.title }} label={`${movie.title} soundtrack`} />
    </article>
  );
}
