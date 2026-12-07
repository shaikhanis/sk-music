import { NavLink, Route, Routes } from 'react-router-dom';
import { Activity, ClipboardCheck, Database, Flag, Gauge, ScrollText, ShieldAlert, Users, Plug } from 'lucide-react';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { AdminOverview, AdminUsers, AdminProviders, AdminCatalogue, AdminModeration, AdminFlags, AdminLogs, AdminApi } from './AdminSections.jsx';
import NotFoundPage from '../system/NotFoundPage.jsx';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/providers', label: 'Providers', icon: Plug },
  { to: '/admin/catalogue', label: 'Catalogue health', icon: Database },
  { to: '/admin/moderation', label: 'Moderation', icon: ClipboardCheck },
  { to: '/admin/flags', label: 'Feature flags', icon: Flag },
  { to: '/admin/logs', label: 'Error logs', icon: ScrollText },
  { to: '/admin/api', label: 'API monitoring', icon: Activity },
];

export default function AdminLayout() {
  useDocumentTitle('Admin');
  return (
    <div className="sk-page sk-admin">
      <header className="sk-page-head">
        <p className="sk-eyebrow">SK admin console</p>
        <h1 className="sk-page-head__title">Operations</h1>
      </header>
      <aside className="sk-admin__rbac" role="note">
        <ShieldAlert size={20} aria-hidden="true" />
        <p>
          <strong>Demo access: no authentication.</strong> In production this console is reachable only by staff with the <code>admin</code> role, enforced on the server (role-based access, MFA and an audit log). Here every visitor can open it, so it shows only sample data and controls this browser’s demo settings.
        </p>
      </aside>
      <div className="sk-admin__layout">
        <nav className="sk-admin__nav" aria-label="Admin sections">
          {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="sk-admin__link">
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sk-admin__content">
          <Routes>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="providers" element={<AdminProviders />} />
            <Route path="catalogue" element={<AdminCatalogue />} />
            <Route path="moderation" element={<AdminModeration />} />
            <Route path="flags" element={<AdminFlags />} />
            <Route path="logs" element={<AdminLogs />} />
            <Route path="api" element={<AdminApi />} />
            <Route path="*" element={<NotFoundPage title="No such admin page" message="Pick a section from the admin menu." />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
