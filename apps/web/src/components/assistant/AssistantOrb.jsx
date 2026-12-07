/**
 * Animated SK orb with a radial waveform. Decorative: state is also conveyed in text.
 * `active` speeds up the waveform (music playing / assistant busy).
 */
export function AssistantOrb({ size = 160, active = false }) {
  const bars = 36;
  return (
    <div className={`sk-orb ${active ? 'is-active' : ''}`} style={{ '--sk-orb-size': `${size}px` }} aria-hidden="true">
      <div className="sk-orb__glow" />
      <div className="sk-orb__ring">
        {Array.from({ length: bars }, (_, i) => (
          <i key={i} style={{ transform: `rotate(${(360 / bars) * i}deg) translateY(calc(var(--sk-orb-size) * -0.42))`, animationDelay: `${(i * 97) % 1100}ms` }} />
        ))}
      </div>
      <div className="sk-orb__core">
        <svg viewBox="0 0 48 48" className="sk-orb__wave">
          <path d="M6 24 C 10 14, 14 34, 18 24 S 26 10, 30 24 S 38 36, 42 24" />
        </svg>
      </div>
    </div>
  );
}
