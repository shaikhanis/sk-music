import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { CheckCircle2, CircleSlash } from 'lucide-react';
import { streamsApi } from '../../services/streams/streamsApi.js';

const LINKS = [
  { to: '/settings', label: 'General', end: true },
  { to: '/settings/account', label: 'Account' },
  { to: '/settings/audio', label: 'Audio' },
  { to: '/settings/privacy', label: 'Privacy' },
];

export function SettingsLayout() {
  return (
    <div className="sk-page sk-page--narrow">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Settings</p>
        <h1 className="sk-page-head__title">Make SK yours</h1>
      </header>
      <nav className="sk-subnav" aria-label="Settings sections">
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `sk-subnav__link ${isActive ? 'is-active' : ''}`}>
            {l.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

function ProviderRow({ name, ready, detail }) {
  const Icon = ready ? CheckCircle2 : CircleSlash;
  return (
    <li className={`sk-provider-row ${ready ? 'is-ready' : ''}`}>
      <Icon size={16} aria-hidden="true" />
      <span>
        <strong>{name}</strong> — {detail}
      </span>
    </li>
  );
}

/** Which streaming providers this deployment has credentials for (checked server-side). */
export function ProviderStatus() {
  const [providers, setProviders] = useState(null);
  useEffect(() => {
    let live = true;
    streamsApi.providers().then((p) => live && setProviders(p));
    return () => {
      live = false;
    };
  }, []);
  if (!providers) return <p className="sk-subtle" role="status">Checking streaming providers…</p>;
  const offline = providers.error === 'network_error' || providers.error === 'not_configured';
  return (
    <div className="sk-provider-status">
      {offline && <p className="sk-subtle">The streaming API is not reachable from this build, so songs cannot be looked up.</p>}
      <ul className="sk-provider-list">
        <ProviderRow name="YouTube search" ready={providers.youtube?.search} detail={providers.youtube?.search ? 'finds official uploads for catalogue songs' : 'not configured (needs a YouTube Data API key on the server)'} />
        <ProviderRow name="YouTube links" ready={providers.youtube?.links} detail={providers.youtube?.links ? 'paste a youtube.com link in Search to play it' : 'unavailable'} />
        <ProviderRow name="Jamendo licensed audio" ready={providers.jamendo?.search} detail={providers.jamendo?.search ? 'Creative Commons tracks, non-commercial use' : 'not configured (needs a Jamendo client ID on the server)'} />
      </ul>
    </div>
  );
}
