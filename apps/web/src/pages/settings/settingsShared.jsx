import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { CheckCircle2, CircleSlash } from 'lucide-react';
import { discoverApi, streamsApi } from '../../services/streams/streamsApi.js';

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

/** YouTube's state from the live health check: up, quota used up, or failing. */
function youtubeHealthText(health) {
  const yt = health?.providers?.find((p) => p.id === 'youtube');
  if (!yt) return null;
  if (yt.status === 'up') return 'working now';
  return yt.message ? `not working now: ${yt.message}` : 'not working now';
}

/**
 * Which providers this deployment can use (checked server-side, keys never sent), and how
 * YouTube search is doing right now (live health check: quota, errors).
 */
export function ProviderStatus() {
  const [providers, setProviders] = useState(null);
  const [health, setHealth] = useState(null);
  useEffect(() => {
    let live = true;
    streamsApi.providers().then((p) => live && setProviders(p));
    discoverApi
      .health()
      .then((res) => live && setHealth(res?.ok ? res.data : null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!providers) return <p className="sk-subtle" role="status">Checking streaming providers…</p>;
  const offline = providers.error === 'network_error' || providers.error === 'not_configured';
  const search = providers.youtube?.search;
  const healthText = search ? youtubeHealthText(health) : null;
  const searchWorking = search && (!healthText || healthText === 'working now');
  return (
    <div className="sk-provider-status">
      {offline && <p className="sk-subtle">The streaming API is not reachable from this build, so songs cannot be looked up.</p>}
      <ul className="sk-provider-list">
        <ProviderRow
          name="Full songs from official YouTube uploads"
          ready={!offline}
          detail={offline ? 'unavailable' : 'verified official uploads for SK’s songs, plus official videos recorded on Wikidata for other songs (no key needed)'}
        />
        <ProviderRow
          name="YouTube search for any song"
          ready={Boolean(searchWorking)}
          detail={
            search
              ? `configured${healthText ? `, ${healthText}` : ''}. Finds official uploads for songs SK doesn’t know yet (limited daily quota)`
              : 'not configured. Without a YouTube Data API key on the server, songs that SK can’t find an official upload for offer a 30-second preview instead'
          }
        />
        <ProviderRow name="YouTube links" ready={providers.youtube?.links} detail={providers.youtube?.links ? 'paste a youtube.com link in Search to play it' : 'unavailable'} />
        <ProviderRow name="Jamendo licensed audio" ready={providers.jamendo?.search} detail={providers.jamendo?.search ? 'Creative Commons tracks, non-commercial use' : 'not configured (needs a Jamendo client ID on the server)'} />
        <ProviderRow name="Free Music (Internet Archive)" ready={!offline} detail="full-length Creative Commons releases from netlabels" />
      </ul>
    </div>
  );
}
