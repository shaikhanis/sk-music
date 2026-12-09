import { useId, useRef } from 'react';
import { FlaskConical, Info } from 'lucide-react';
import { initials } from '@sk/shared';

/** Toggle chip used for filters and preferences. */
export function Chip({ selected = false, onClick, icon: Icon, children, as = 'button', ...rest }) {
  const Tag = as;
  return (
    <Tag type={as === 'button' ? 'button' : undefined} className={`sk-chip ${selected ? 'is-selected' : ''}`} aria-pressed={as === 'button' ? selected : undefined} onClick={onClick} {...rest}>
      {Icon && <Icon size={15} aria-hidden="true" />}
      <span>{children}</span>
    </Tag>
  );
}

/** Accessible on/off switch. */
export function Switch({ checked, onChange, label, description, disabled = false }) {
  const id = useId();
  return (
    <div className={`sk-switch-row ${disabled ? 'is-disabled' : ''}`}>
      <div className="sk-switch-row__text">
        <label htmlFor={id} className="sk-switch-row__label">
          {label}
        </label>
        {description && <p className="sk-switch-row__desc">{description}</p>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} className={`sk-switch ${checked ? 'is-on' : ''}`} onClick={() => onChange(!checked)}>
        <span className="sk-switch__thumb" />
      </button>
    </div>
  );
}

/** Tabs following the WAI-ARIA tabs pattern (arrow-key navigation). */
export function Tabs({ tabs, value, onChange, label }) {
  const listRef = useRef(null);
  const onKeyDown = (event) => {
    const index = tabs.findIndex((t) => t.id === value);
    let next = null;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };
  return (
    <div className="sk-tabs" role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={`panel-${tab.id}`}
          tabIndex={tab.id === value ? 0 : -1}
          className={`sk-tabs__tab ${tab.id === value ? 'is-active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {typeof tab.count === 'number' && <span className="sk-tabs__count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, children }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className="sk-tabpanel">
      {children}
    </div>
  );
}

/** Purposeful empty state: says why it is empty and what to do next. */
export function EmptyState({ icon: Icon = Info, title, children, action }) {
  return (
    <div className="sk-empty">
      <span className="sk-empty__icon" aria-hidden="true">
        <Icon size={26} />
      </span>
      <h3 className="sk-empty__title">{title}</h3>
      {children && <p className="sk-empty__text">{children}</p>}
      {action && <div className="sk-empty__action">{action}</div>}
    </div>
  );
}

/** A short, plain note (privacy, how something works). Title only when one is given. */
export function DemoNotice({ children, title = null, compact = false }) {
  return (
    <aside className={`sk-demo-notice ${compact ? 'sk-demo-notice--compact' : ''}`} role="note">
      <FlaskConical size={compact ? 14 : 18} aria-hidden="true" />
      <div>
        {!compact && title && <strong>{title}. </strong>}
        <span>{children}</span>
      </div>
    </aside>
  );
}

export function DemoBadge({ children = 'Demo' }) {
  return <span className="sk-demo-badge">{children}</span>;
}

/** Initials avatar with a chosen hue. No photos are stored in Phase 1. */
export function Avatar({ name, hue = 265, size = 36 }) {
  return (
    <span
      className="sk-avatar"
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${hue} 80% 62%), hsl(${(hue + 50) % 360} 85% 52%))` }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="sk-page-skeleton" role="status" aria-live="polite">
      <span className="sk-skeleton sk-page-skeleton__title" aria-hidden="true" />
      {[0, 1].map((row) => (
        <span key={row} className="sk-page-skeleton__row" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className="sk-skeleton sk-page-skeleton__card" />
          ))}
        </span>
      ))}
      <span className="visually-hidden">Loading</span>
    </div>
  );
}
