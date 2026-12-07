import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { LogIn, Mic, Moon, Settings, Shield, Sun, User, UserPlus, Users } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { CommandBar } from '../search/CommandBar.jsx';
import { IconButton } from '../ui/Button.jsx';
import { Avatar } from '../ui/Primitives.jsx';
import { Menu } from '../ui/Menu.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { uiActions } from '../../features/ui/uiSlice.js';

function AccountMenu() {
  const navigate = useNavigate();
  const { displayName, avatarHue } = useSelector((s) => s.settings);
  const items = [
    { label: 'Profile', icon: User, onSelect: () => navigate('/profile') },
    { label: 'Family Room', icon: Users, onSelect: () => navigate('/family') },
    { label: 'Settings', icon: Settings, onSelect: () => navigate('/settings') },
    { label: 'Sign in', icon: LogIn, onSelect: () => navigate('/login') },
    { label: 'Create account', icon: UserPlus, onSelect: () => navigate('/register') },
    { label: 'Admin console', icon: Shield, onSelect: () => navigate('/admin') },
  ];
  return (
    <Menu label={`Account menu for ${displayName}`} items={items} triggerClassName="sk-account">
      <Avatar name={displayName} hue={avatarHue} size={34} />
    </Menu>
  );
}

export function TopBar() {
  const dispatch = useDispatch();
  const theme = useSelector((s) => s.settings.theme);
  const isDark = theme !== 'light';
  return (
    <header className="sk-topbar">
      <Link to="/" className="sk-topbar__brand" aria-label="SK Music Universe home">
        <Logo compact />
      </Link>
      <div className="sk-topbar__search">
        <CommandBar />
      </div>
      <div className="sk-topbar__actions">
        <button type="button" className="sk-ask-btn" onClick={() => dispatch(uiActions.setAssistantOpen(true))} aria-label="Ask SK AI">
          <span className="sk-ask-btn__orb" aria-hidden="true">
            <Mic size={16} />
          </span>
          <span className="sk-ask-btn__label">Ask SK</span>
        </button>
        <IconButton
          icon={isDark ? Sun : Moon}
          label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => dispatch(settingsActions.updateSettings({ theme: isDark ? 'light' : 'dark' }))}
          className="sk-topbar__theme"
        />
        <AccountMenu />
      </div>
    </header>
  );
}
