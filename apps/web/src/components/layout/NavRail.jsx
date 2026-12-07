import { Link, NavLink } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Plus, Shield } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { Artwork } from '../artwork/Artwork.jsx';
import { selectIsAdmin } from '../../features/auth/authSlice.js';
import { NAV_FOOTER, NAV_LIBRARY, NAV_PRIMARY, NAV_UNIVERSE } from './navigation.js';

function RailLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `sk-rail__link ${isActive ? 'is-active' : ''}`} title={label}>
      <Icon size={20} aria-hidden="true" />
      <span className="sk-rail__label">{label}</span>
    </NavLink>
  );
}

function Group({ label, items }) {
  return (
    <div className="sk-rail__group">
      {label && <p className="sk-rail__group-label">{label}</p>}
      <ul>
        {items.map((item) => (
          <li key={item.to}>
            <RailLink {...item} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Desktop navigation rail: compact icons at 1024px, full labels from 1280px. */
export function NavRail() {
  const playlists = useSelector((s) => s.library.playlists);
  const isAdmin = useSelector(selectIsAdmin);
  return (
    <nav className="sk-rail" aria-label="Main">
      <Link to="/" className="sk-rail__brand" aria-label="SK Music Universe home">
        <span className="sk-rail__brand-full">
          <Logo />
        </span>
        <span className="sk-rail__brand-compact">
          <Logo compact />
        </span>
      </Link>
      <div className="sk-rail__scroll">
        <Group items={NAV_PRIMARY} />
        <Group label="Universe" items={NAV_UNIVERSE} />
        <Group label="Library" items={NAV_LIBRARY} />
        <div className="sk-rail__group sk-rail__playlists">
          <div className="sk-rail__group-head">
            <p className="sk-rail__group-label">Your playlists</p>
            <Link to="/library?new=1" className="sk-rail__add" aria-label="Create playlist" title="Create playlist">
              <Plus size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul>
            {playlists.slice(0, 6).map((p) => (
              <li key={p.id}>
                <NavLink to={`/playlist/${p.id}`} className={({ isActive }) => `sk-rail__playlist ${isActive ? 'is-active' : ''}`}>
                  <Artwork seed={p.id} size="xs" rounded="sm" />
                  <span className="sk-truncate">{p.name}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="sk-rail__footer">
        <ul>
          {NAV_FOOTER.map((item) => (
            <li key={item.to}>
              <RailLink {...item} />
            </li>
          ))}
          {isAdmin && (
            <li>
              <RailLink to="/admin" label="Admin" icon={Shield} />
            </li>
          )}
        </ul>
      </div>
    </nav>
  );
}
