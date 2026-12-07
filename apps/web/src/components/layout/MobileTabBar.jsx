import { NavLink } from 'react-router-dom';
import { TAB_BAR } from './navigation.js';

export function MobileTabBar() {
  return (
    <nav className="sk-tabbar" aria-label="Primary">
      <ul>
        {TAB_BAR.map(({ to, label, icon: Icon, end, featured }) => (
          <li key={to}>
            <NavLink to={to} end={end} className={({ isActive }) => `sk-tabbar__link ${featured ? 'is-featured' : ''} ${isActive ? 'is-active' : ''}`}>
              <span className="sk-tabbar__icon">
                <Icon size={featured ? 22 : 20} aria-hidden="true" />
              </span>
              <span className="sk-tabbar__label">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
