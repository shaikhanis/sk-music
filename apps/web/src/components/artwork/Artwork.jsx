import { memo, useState } from 'react';
import { hashString, initials } from '@sk/shared';

/**
 * Artwork. Real images come first: official cover art from Apple (matched to the exact recording)
 * and freely licensed artist photos from Wikipedia. When there is no image, or it fails to load,
 * SK draws an original cover from a deterministic seed, so nothing is ever blank and nothing
 * imitates a real cover or a real person.
 */
const MOTIFS = ['rings', 'waves', 'grid', 'sun', 'vinyl', 'bars'];

export function paletteFor(seed) {
  const h = hashString(seed);
  const hue = (h % 300) + 200; // biased towards violet / blue / magenta / teal
  const a = hue % 360;
  const b = (a + 35 + ((h >>> 8) % 90)) % 360;
  const c = (a + 180 + ((h >>> 4) % 40)) % 360;
  return { a, b, c, motif: MOTIFS[(h >>> 12) % MOTIFS.length], tilt: (h >>> 6) % 60 - 30 };
}

function Motif({ type, tilt }) {
  const common = { fill: 'none', stroke: 'rgba(255,255,255,0.38)', strokeWidth: 1.2 };
  switch (type) {
    case 'rings':
      return (
        <g {...common} transform={`rotate(${tilt} 50 50)`}>
          {[14, 24, 34, 44, 54].map((r) => (
            <circle key={r} cx="72" cy="30" r={r} />
          ))}
        </g>
      );
    case 'waves':
      return (
        <g {...common}>
          {[30, 42, 54, 66, 78].map((y, i) => (
            <path key={y} d={`M0 ${y} C 25 ${y - 14 - i * 2}, 50 ${y + 14 + i}, 100 ${y - 6}`} />
          ))}
        </g>
      );
    case 'grid':
      return (
        <g {...common} strokeWidth="0.8" transform={`skewY(${tilt / 3})`}>
          {[10, 25, 40, 55, 70, 85].map((v) => (
            <path key={v} d={`M${v} 0 V100 M0 ${v} H100`} />
          ))}
        </g>
      );
    case 'sun':
      return (
        <g>
          <circle cx="50" cy="58" r="22" fill="rgba(255,255,255,0.22)" />
          {[66, 72, 78, 84].map((y) => (
            <rect key={y} x="20" y={y} width="60" height="2.2" fill="rgba(0,0,0,0.35)" />
          ))}
        </g>
      );
    case 'vinyl':
      return (
        <g {...common}>
          {[8, 14, 20, 26, 32, 38].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} strokeWidth={r === 8 ? 3 : 0.7} />
          ))}
        </g>
      );
    default:
      return (
        <g fill="rgba(255,255,255,0.28)">
          {[12, 24, 36, 48, 60, 72, 84].map((x, i) => {
            const h = 18 + (((i * 37 + tilt + 60) % 50) + 50) % 50; // always 18–67
            return <rect key={x} x={x} y={90 - h} width="6" height={h} rx="3" />;
          })}
        </g>
      );
  }
}

/** An image that hides itself when it fails, leaving the generated art underneath. */
function SafeImage({ src, className, alt = '' }) {
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) return null;
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />;
}

/** Square cover for tracks, albums, playlists and mixes. */
export const Artwork = memo(function Artwork({ seed, title, label, src = null, size = 'md', rounded = 'md', showTitle = false, className = '' }) {
  const p = paletteFor(seed ?? title ?? 'sk');
  return (
    <div
      className={`sk-art sk-art--${size} sk-art--r-${rounded} ${className}`}
      style={{ background: `linear-gradient(${135 + p.tilt}deg, hsl(${p.a} 78% 56%), hsl(${p.b} 82% 42%) 58%, hsl(${p.c} 70% 22%))` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg className="sk-art__motif" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <Motif type={p.motif} tilt={p.tilt} />
      </svg>
      {/* Provider artwork (licensed thumbnail) is shown only when the source supplies it. */}
      <SafeImage className="sk-art__img" src={src} />
      {showTitle && title && !src && <span className="sk-art__title">{title}</span>}
    </div>
  );
});

/**
 * Circular artist portrait: a freely licensed photo (Wikipedia/Wikimedia Commons) when one exists,
 * otherwise a monogram. SK never shows a generated or lookalike face.
 */
export const ArtistPortrait = memo(function ArtistPortrait({ id, name, src = null, size = 'md', className = '' }) {
  const p = paletteFor(`artist-${id}`);
  return (
    <div
      className={`sk-portrait sk-portrait--${size} ${src ? 'has-photo' : ''} ${className}`}
      style={{ background: `radial-gradient(circle at 30% 25%, hsl(${p.b} 85% 66%), hsl(${p.a} 75% 45%) 45%, hsl(${p.c} 60% 18%))` }}
      aria-hidden="true"
    >
      <svg className="sk-portrait__rings" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" />
        <circle cx="50" cy="50" r="38" />
      </svg>
      <span className="sk-portrait__mono">{initials(name)}</span>
      <SafeImage className="sk-portrait__img" src={src} />
    </div>
  );
});

/** Cinematic typographic poster for films. */
export const MoviePoster = memo(function MoviePoster({ movie, size = 'md', className = '' }) {
  const p = paletteFor(`movie-${movie.id}`);
  return (
    <div
      className={`sk-poster sk-poster--${size} ${className}`}
      style={{ background: `linear-gradient(170deg, hsl(${p.a} 70% 48%) 0%, hsl(${p.b} 72% 30%) 55%, #05060d 100%)` }}
      aria-hidden="true"
    >
      <svg className="sk-poster__motif" viewBox="0 0 100 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g transform="scale(1 1.5)">
          <Motif type={p.motif} tilt={p.tilt} />
        </g>
      </svg>
      {movie.artwork && (
        <span className="sk-poster__cover">
          <SafeImage className="sk-poster__img" src={movie.artwork} />
        </span>
      )}
      <span className="sk-poster__year">{movie.year}</span>
      <span className="sk-poster__title">{movie.title}</span>
      <span className="sk-poster__foot">Original Soundtrack</span>
    </div>
  );
});

/**
 * Playlist cover: a 2×2 mosaic of its first four covers when they exist, else the first cover,
 * else SK's generated art.
 */
export const PlaylistCover = memo(function PlaylistCover({ seed, trackIds = [], artworkOf, size = 'md', rounded = 'md', className = '' }) {
  const covers = [];
  for (const id of trackIds) {
    const a = artworkOf ? artworkOf(id) : null;
    if (a && !covers.includes(a)) covers.push(a);
    if (covers.length === 4) break;
  }
  if (covers.length < 4) return <Artwork seed={seed} src={covers[0] ?? null} size={size} rounded={rounded} className={className} />;
  return (
    <div className={`sk-art sk-art--${size} sk-art--r-${rounded} sk-art--mosaic ${className}`} aria-hidden="true">
      {covers.map((c) => (
        <SafeImage key={c} className="sk-art__tile" src={c} />
      ))}
    </div>
  );
});
