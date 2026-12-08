import { Link, NavLink } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Plus, Shield } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { PlaylistCover } from '../artwork/Artwork.jsx';
import { trackArtwork } from '../../utils/media.js';
import { selectIsAdmin } from '../../features/auth/authSlice.js';
import { NAV_AI, NAV_FOOTER, NAV_LIBRARY, NAV_MUSIC, NAV_PRIMARY } from './navigation.js';

function RailLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `sk-rail__link ${isActive ? 'is-active' : ''}`} title={label}>
      <Icon size={19} aria-hidden="true" />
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

/** Desktop sidebar: icons only from 1024px, full labels and playlists from 1280px. */
export function NavRail() {
  const playlists = useSelector((s) => s.library.playlists);
  const isAdmin = useSelector(selectIsAdmin);
  return (
    <nav className="sk-rail" aria-label="Main">
      <Link to="/" className="sk-rail__brand" aria-label="SK Music home">
        <span className="sk-rail__brand-full">
          <Logo />
        </span>
        <span className="sk-rail__brand-compact">
          <Logo compact />
        </span>
      </Link>
      <div className="sk-rail__scroll">
        <Group items={NAV_PRIMARY} />
        <Group label="Music" items={NAV_MUSIC} />
        <Group label="Your library" items={NAV_LIBRARY} />
        <Group label="Assistant" items={NAV_AI} />
        <div className="sk-rail__group sk-rail__playlists">
          <div className="sk-rail__group-head">
            <p className="sk-rail__group-label">Playlists</p>
            <Link to="/library?new=1" className="sk-rail__add" aria-label="Create playlist" title="Create playlist">
              <Plus size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul>
            {playlists.slice(0, 8).map((p) => (
              <li key={p.id}>
                <NavLink to={`/playlist/${p.id}`} className={({ isActive }) => `sk-rail__playlist ${isActive ? 'is-active' : ''}`}>
                  <PlaylistCover seed={p.id} trackIds={p.trackIds} artworkOf={trackArtwork} size="xs" />
                  <span className="sk-rail__playlist-text">
                    <span className="sk-truncate">{p.name}</span>
                    <span className="sk-rail__playlist-sub">
                      Playlist · {p.trackIds.length} {p.trackIds.length === 1 ? 'song' : 'songs'}
                    </span>
                  </span>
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
