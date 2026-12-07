import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { catalogue } from '../../services/engine.js';

/** Comma-separated artist links. Every credited person has a profile page. */
export function ArtistLinks({ ids, max = 3, className = '', fallback = null }) {
  const artists = catalogue.getArtists(ids ?? []);
  // Provider tracks (YouTube, Jamendo) have no SK artist profile: show the credited name.
  if (!artists.length && fallback) return <span className={`sk-artist-links ${className}`}>{fallback}</span>;
  const shown = artists.slice(0, max);
  const extra = artists.length - shown.length;
  return (
    <span className={`sk-artist-links ${className}`}>
      {shown.map((artist, i) => (
        <Fragment key={artist.id}>
          {i > 0 && ', '}
          <Link className="sk-link" to={`/artist/${artist.id}`} onClick={(e) => e.stopPropagation()}>
            {artist.name}
          </Link>
        </Fragment>
      ))}
      {extra > 0 && ` +${extra}`}
    </span>
  );
}
