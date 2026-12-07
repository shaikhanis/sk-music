import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { LogoMark } from '../../components/brand/Logo.jsx';

/** Last-resort error screen. It renders outside the shell, so it uses plain links. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="sk-fatal">
      <LogoMark size={64} />
      <h1>{notFound ? 'This page is not in our universe' : 'Something went off-key'}</h1>
      <p className="sk-muted">
        {notFound ? 'The link may be old or mistyped.' : 'An unexpected error stopped this page. Your library and settings are safe on this device.'}
      </p>
      <div className="sk-fatal__actions">
        <a className="sk-btn sk-btn--primary sk-btn--md" href="/">
          Back to Home
        </a>
        <button type="button" className="sk-btn sk-btn--secondary sk-btn--md" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </main>
  );
}
