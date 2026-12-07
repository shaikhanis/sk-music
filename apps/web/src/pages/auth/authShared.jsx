import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { LogoMark } from '../../components/brand/Logo.jsx';
import { IconButton } from '../../components/ui/Button.jsx';
import { passwordStrength, safeNext, useAuthState } from './authUtils.js';

/** Signed-in visitors do not need the sign-in pages. */
export function RedirectIfSignedIn({ children }) {
  const auth = useAuthState();
  const { search } = useLocation();
  if (auth.status === 'signedIn') return <Navigate to={safeNext(search)} replace />;
  return children;
}

export function TextField({ id, label, value, onChange, error, hint, ...props }) {
  const described = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="sk-field">
      <label className="sk-field__label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className={`sk-input ${error ? 'is-invalid' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={described} {...props} />
      {hint && (
        <p id={`${id}-hint`} className="sk-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="sk-field__error">
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordField({ id, label, value, onChange, autoComplete, error, describedBy }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="sk-field">
      <label className="sk-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="sk-input-group">
        <input
          id={id}
          className={`sk-input ${error ? 'is-invalid' : ''}`}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={128}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? `${id}-err` : null, describedBy].filter(Boolean).join(' ') || undefined}
        />
        <IconButton icon={visible ? EyeOff : Eye} size="sm" label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((v) => !v)} />
      </div>
      {error && (
        <p id={`${id}-err`} className="sk-field__error">
          {error}
        </p>
      )}
    </div>
  );
}

export function StrengthMeter({ id, password }) {
  const strength = passwordStrength(password);
  return (
    <div className="sk-strength" id={id} aria-live="polite">
      <div className={`sk-strength__bar sk-strength__bar--${strength.score}`} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <span className="sk-subtle">{password ? `Strength: ${strength.label}` : 'At least 10 characters, mixing letters with numbers or symbols.'}</span>
    </div>
  );
}

/** A form-level error from the server, announced to screen readers. */
export function FormAlert({ children }) {
  if (!children) return null;
  return (
    <p className="sk-form-alert" role="alert">
      <AlertTriangle size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function AuthLayout({ title, subtitle, children }) {
  const { server } = useAuthState();
  return (
    <div className="sk-auth">
      <div className="sk-auth__panel">
        <div className="sk-auth__brand">
          <LogoMark size={44} />
        </div>
        <h1 className="sk-auth__title">{title}</h1>
        <p className="sk-muted">{subtitle}</p>
        {server === false && (
          <aside className="sk-auth__warning" role="note">
            <ShieldAlert size={18} aria-hidden="true" />
            <span>
              <strong>Accounts are not available in this deployment.</strong> The SK server or its database is not configured here, so you cannot sign in. You can keep using SK as a guest: your library stays on this device.
            </span>
          </aside>
        )}
        {children}
      </div>
    </div>
  );
}
