import { NavLink, Route, Routes } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Activity, ClipboardCheck, Database, Flag, Gauge, LogIn, Plug, ScrollText, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { selectIsAdmin } from '../../features/auth/authSlice.js';
import { AdminOverview, AdminUsers, AdminProviders, AdminCatalogue, AdminModeration, AdminFlags, AdminLogs, AdminApi } from './AdminSections.jsx';
import { LiveAudit, LiveCatalogue, LiveModeration, LiveOverview, LiveProviders, LiveUsers } from './AdminLive.jsx';
import NotFoundPage from '../system/NotFoundPage.jsx';

const LIVE_NAV = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/providers', label: 'Providers & sync', icon: Plug },
  { to: '/admin/catalogue', label: 'Catalogue review', icon: Database },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
  { to: '/admin/moderation', label: 'Moderation', icon: ClipboardCheck },
  { to: '/admin/flags', label: 'Feature flags', icon: Flag },
];

const DEMO_NAV = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/providers', label: 'Providers', icon: Plug },
  { to: '/admin/catalogue', label: 'Catalogue health', icon: Database },
  { to: '/admin/moderation', label: 'Moderation', icon: ClipboardCheck },
  { to: '/admin/flags', label: 'Feature flags', icon: Flag },
  { to: '/admin/logs', label: 'Error logs', icon: ScrollText },
  { to: '/admin/api', label: 'API monitoring', icon: Activity },
];

const missing = <NotFoundPage title="No such admin page" message="Pick a section from the admin menu." />;

function Console({ nav, children }) {
  return (
    <div className="sk-admin__layout">
      <nav className="sk-admin__nav" aria-label="Admin sections">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="sk-admin__link">
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sk-admin__content">{children}</div>
    </div>
  );
}

/**
 * Admin console. The server enforces the admin role on every /api/v1/admin request; this page
 * only decides what to show. Without accounts in this deployment, a labelled sample preview is shown.
 */
export default function AdminLayout() {
  useDocumentTitle('Admin');
  const auth = useSelector((s) => s.auth);
  const isAdmin = useSelector(selectIsAdmin);

  let body;
  if (auth.status === 'checking') {
    body = (
      <p className="sk-subtle" role="status">
        Checking your access…
      </p>
    );
  } else if (isAdmin) {
    body = (
      <>
        <aside className="sk-admin__rbac sk-admin__rbac--ok" role="note">
          <ShieldCheck size={20} aria-hidden="true" />
          <p>
            <strong>Signed in as an administrator.</strong> Every action here is checked on the server and written to the audit log.
          </p>
        </aside>
        <Console nav={LIVE_NAV}>
          <Routes>
            <Route index element={<LiveOverview />} />
            <Route path="users" element={<LiveUsers />} />
            <Route path="providers" element={<LiveProviders />} />
            <Route path="catalogue" element={<LiveCatalogue />} />
            <Route path="audit" element={<LiveAudit />} />
            <Route path="moderation" element={<LiveModeration />} />
            <Route path="flags" element={<AdminFlags />} />
            <Route path="*" element={missing} />
          </Routes>
        </Console>
      </>
    );
  } else if (auth.server === false) {
    body = (
      <>
        <aside className="sk-admin__rbac" role="note">
          <ShieldAlert size={20} aria-hidden="true" />
          <p>
            <strong>Sample preview: accounts are not configured in this deployment.</strong> With the SK server connected, this console is available only to accounts with the <code>admin</code> role, enforced on the server. This preview shows sample data and controls only this browser’s settings.
          </p>
        </aside>
        <Console nav={DEMO_NAV}>
          <Routes>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="providers" element={<AdminProviders />} />
            <Route path="catalogue" element={<AdminCatalogue />} />
            <Route path="moderation" element={<AdminModeration />} />
            <Route path="flags" element={<AdminFlags />} />
            <Route path="logs" element={<AdminLogs />} />
            <Route path="api" element={<AdminApi />} />
            <Route path="*" element={missing} />
          </Routes>
        </Console>
      </>
    );
  } else {
    const signedIn = auth.status === 'signedIn';
    body = (
      <EmptyState
        icon={ShieldAlert}
        title="Admin access required"
        action={
          !signedIn && (
            <Button variant="primary" icon={LogIn} to="/login?next=/admin">
              Sign in
            </Button>
          )
        }
      >
        {signedIn ? 'Your account does not have the admin role. Ask an existing administrator if you need access.' : 'Sign in with an administrator account to open the console.'}
      </EmptyState>
    );
  }

  return (
    <div className="sk-page sk-admin">
      <header className="sk-page-head">
        <p className="sk-eyebrow">SK admin console</p>
        <h1 className="sk-page-head__title">Operations</h1>
      </header>
      {body}
    </div>
  );
}
