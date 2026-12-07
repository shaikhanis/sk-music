import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

/** Titled page section. Each home section passes its own `tone` for a distinct identity. */
export function Section({ id, eyebrow, title, description, action, actionTo, tone, children, className = '', headingLevel = 2 }) {
  const Heading = `h${headingLevel}`;
  return (
    <section className={`sk-section ${tone ? `sk-section--${tone}` : ''} ${className}`} aria-labelledby={id ? `${id}-title` : undefined}>
      <header className="sk-section__header">
        <div className="sk-section__titles">
          {eyebrow && <p className="sk-eyebrow">{eyebrow}</p>}
          <Heading id={id ? `${id}-title` : undefined} className="sk-section__title">
            {title}
          </Heading>
          {description && <p className="sk-section__desc">{description}</p>}
        </div>
        {action && actionTo && (
          <Link to={actionTo} className="sk-section__action">
            {action}
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}
