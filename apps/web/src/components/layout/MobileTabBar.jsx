import { NavLink } from 'react-router-dom';
import { TAB_BAR } from './navigation.js';

/** Phones and tablets: the four main destinations, always one tap away. */
export function MobileTabBar() {
  return (
    <nav className="sk-tabbar" aria-label="Primary">
      <ul>
        {TAB_BAR.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink to={to} end={end} className={({ isActive }) => `sk-tabbar__link ${isActive ? 'is-active' : ''}`}>
              <Icon size={24} aria-hidden="true" className="sk-tabbar__icon" />
              <span className="sk-tabbar__label">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
