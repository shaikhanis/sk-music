/** Original SK mark: a sound wave inside a rounded square, in SK gold. */
export function LogoMark({ size = 36, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="#eeac3c" />
      <g fill="#1b1305">
        <rect x="16" y="27" width="5" height="10" rx="2.5" />
        <rect x="24.5" y="19" width="5" height="26" rx="2.5" />
        <rect x="33" y="23" width="5" height="18" rx="2.5" />
        <rect x="41.5" y="29" width="5" height="6" rx="2.5" />
      </g>
    </svg>
  );
}

export function Logo({ compact = false }) {
  return (
    <span className="sk-logo">
      <LogoMark size={compact ? 32 : 34} />
      {!compact && (
        <span className="sk-logo__text">
          <span className="sk-logo__name">SK Music</span>
          <span className="sk-logo__sub">Your Music. Your Mood. Your Universe.</span>
        </span>
      )}
    </span>
  );
}
