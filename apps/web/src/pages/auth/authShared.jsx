import { useState } from 'react';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { LogoMark } from '../../components/brand/Logo.jsx';
import { IconButton } from '../../components/ui/Button.jsx';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Rough strength estimate for user guidance only. Real policy is enforced server-side in Phase 2. */
export function passwordStrength(pw) {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const capped = Math.min(4, score);
  return { score: capped, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][capped] };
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

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="sk-auth">
      <div className="sk-auth__panel">
        <div className="sk-auth__brand">
          <LogoMark size={44} />
        </div>
        <h1 className="sk-auth__title">{title}</h1>
        <p className="sk-muted">{subtitle}</p>
        <aside className="sk-auth__warning" role="note">
          <ShieldAlert size={18} aria-hidden="true" />
          <span>
            <strong>Accounts are not live yet.</strong> This form only checks what you type in your browser. Nothing is sent, stored or logged in. Secure sign-in (hashed passwords, verified email, Google OAuth) arrives in Phase 2.
          </span>
        </aside>
        {children}
      </div>
    </div>
  );
}
