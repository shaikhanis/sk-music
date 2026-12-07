import { useId } from 'react';

/** Original SK mark: a sound-wave planet circled by an orbit. */
export function LogoMark({ size = 36, title }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="0.55" stopColor="#6366f1" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="22" fill={`url(#${id}-g)`} />
      <ellipse cx="32" cy="32" rx="29" ry="9" fill="none" stroke="#67e8f9" strokeWidth="2.4" transform="rotate(-24 32 32)" opacity="0.9" />
      <g fill="#fff">
        <rect x="21" y="27" width="4" height="10" rx="2" />
        <rect x="27.5" y="21" width="4" height="22" rx="2" />
        <rect x="34" y="24" width="4" height="16" rx="2" />
        <rect x="40.5" y="29" width="4" height="6" rx="2" />
      </g>
    </svg>
  );
}

export function Logo({ compact = false }) {
  return (
    <span className="sk-logo">
      <LogoMark size={compact ? 34 : 38} />
      {!compact && (
        <span className="sk-logo__text">
          <span className="sk-logo__name">SK</span>
          <span className="sk-logo__sub">Music Universe</span>
        </span>
      )}
    </span>
  );
}
