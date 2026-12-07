import { Compass, House, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

export default function NotFoundPage({ title = 'Lost in the universe', message = 'We could not find that page. It may have moved, or the link may be mistyped.' }) {
  useDocumentTitle('Not found');
  return (
    <div className="sk-page sk-page--narrow">
      <section className="sk-notfound">
        <p className="sk-notfound__code" aria-hidden="true">
          404
        </p>
        <h1 className="sk-notfound__title">{title}</h1>
        <p className="sk-muted">{message}</p>
        <div className="sk-notfound__actions">
          <Button to="/" variant="primary" icon={House}>
            Go home
          </Button>
          <Button to="/search" icon={Search}>
            Search music
          </Button>
          <Button to="/explore" variant="ghost" icon={Compass}>
            Explore
          </Button>
        </div>
      </section>
    </div>
  );
}

/** Used by detail pages when an id is not in the catalogue. */
export function NotInCatalogue({ kind }) {
  return <NotFoundPage title={`This ${kind} is not in the SK catalogue`} message={`The demo catalogue does not include this ${kind}. Licensed catalogue partners in later phases will widen coverage.`} />;
}
