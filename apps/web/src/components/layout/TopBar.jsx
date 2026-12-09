import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, Bell, LogIn, LogOut, Mic, Settings, Shield, User, UserPlus, Users } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { HandsFreeIndicator, HeardChip } from '../assistant/VoiceIndicators.jsx';
import { CommandBar } from '../search/CommandBar.jsx';
import { IconButton } from '../ui/Button.jsx';
import { Avatar } from '../ui/Primitives.jsx';
import { Menu } from '../ui/Menu.jsx';
import { logout, selectIsAdmin, selectSignedIn } from '../../features/auth/authSlice.js';
import { showToast, uiActions } from '../../features/ui/uiSlice.js';
import { useNotificationPoll } from '../../hooks/useNotifications.js';
import { greeting } from '../../utils/media.js';
import { TAB_ROOTS } from './navigation.js';

function AccountMenu() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { displayName, avatarHue } = useSelector((s) => s.settings);
  const signedIn = useSelector(selectSignedIn);
  const isAdmin = useSelector(selectIsAdmin);
  const items = [
    { label: 'Profile', icon: User, onSelect: () => navigate('/profile') },
    { label: 'Family Room', icon: Users, onSelect: () => navigate('/family') },
    { label: 'Settings', icon: Settings, onSelect: () => navigate('/settings') },
    ...(signedIn
      ? [
          { label: 'Notifications', icon: Bell, onSelect: () => navigate('/notifications') },
          ...(isAdmin ? [{ label: 'Admin console', icon: Shield, onSelect: () => navigate('/admin') }] : []),
          {
            label: 'Sign out',
            icon: LogOut,
            onSelect: async () => {
              await dispatch(logout());
              dispatch(showToast('You’re signed out.', 'success'));
              navigate('/');
            },
          },
        ]
      : [
          { label: 'Sign in', icon: LogIn, onSelect: () => navigate('/login') },
          { label: 'Create account', icon: UserPlus, onSelect: () => navigate('/register') },
        ]),
  ];
  return (
    <Menu label={`Account menu for ${displayName}${signedIn ? '' : ' (guest)'}`} items={items} triggerClassName="sk-account">
      <Avatar name={displayName} hue={avatarHue} size={34} />
    </Menu>
  );
}

function NotificationBell() {
  const unread = useSelector((s) => s.auth.unread);
  useNotificationPoll();
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <Link to="/notifications" className="sk-icon-btn sk-icon-btn--ghost sk-icon-btn--md sk-bell" aria-label={label} title={label}>
      <Bell size={20} aria-hidden="true" />
      {unread > 0 && (
        <span className="sk-bell__count" aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}

function BackButton() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (TAB_ROOTS.has(pathname)) return null;
  // React Router numbers history entries; with nothing to go back to (a shared link), go home.
  const canGoBack = (window.history.state?.idx ?? 0) > 0;
  return <IconButton icon={ArrowLeft} label="Back" className="sk-topbar__back" onClick={() => (canGoBack ? navigate(-1) : navigate('/'))} />;
}

/** Sticky, compact: Back (inner pages) or the logo, the greeting on Home, search on large screens, profile. */
export function TopBar() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const displayName = useSelector((s) => s.settings.displayName);
  const signedIn = useSelector(selectSignedIn);
  const home = pathname === '/';
  const firstName = String(displayName ?? '').split(' ')[0];
  return (
    <header className={`sk-topbar ${home ? 'is-home' : ''}`}>
      <BackButton />
      <Link to="/" className="sk-topbar__brand" aria-label="SK Music home">
        <Logo compact />
      </Link>
      {home && (
        // Home's page heading lives here, so the greeting stays in view while scrolling.
        <h1 className="sk-topbar__greeting sk-truncate">
          {greeting()}
          {firstName && firstName !== 'Guest' ? `, ${firstName}` : ''}
        </h1>
      )}
      <div className="sk-topbar__search">
        <CommandBar />
      </div>
      <div className="sk-topbar__actions">
        <HeardChip />
        <HandsFreeIndicator />
        <button type="button" className="sk-ask-btn" onClick={() => dispatch(uiActions.setAssistantOpen(true))} aria-label="Ask SK AI">
          <span className="sk-ask-btn__orb" aria-hidden="true">
            <Mic size={16} />
          </span>
          <span className="sk-ask-btn__label">Ask SK</span>
        </button>
        {signedIn && <NotificationBell />}
        <AccountMenu />
      </div>
    </header>
  );
}
