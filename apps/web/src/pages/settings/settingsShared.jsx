import { NavLink, Outlet } from 'react-router-dom';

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
