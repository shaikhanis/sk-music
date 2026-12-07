import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, LogIn } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { AuthLayout, EMAIL_RE, PasswordField } from './authShared.jsx';

export default function LoginPage() {
  useDocumentTitle('Sign in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [checked, setChecked] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    const next = {};
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    if (Object.keys(next).length) {
      setChecked(false);
      return;
    }
    // Phase 1: no credentials leave the browser. Clear the password from memory immediately.
    setPassword('');
    setChecked(true);
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to sync your library across devices.">
      {checked ? (
        <div className="sk-auth__result" role="status">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p>
            <strong>The form looks valid.</strong> Because accounts are not live, you were not signed in. You can keep using SK as a guest: your library stays on this device.
          </p>
          <div className="sk-form__actions">
            <Button variant="primary" to="/">
              Continue as guest
            </Button>
            <Button variant="ghost" onClick={() => setChecked(false)}>
              Back
            </Button>
          </div>
        </div>
      ) : (
        <form className="sk-form" onSubmit={submit} noValidate>
          <div className="sk-field">
            <label className="sk-field__label" htmlFor="login-email">
              Email
            </label>
            <input
              id="login-email"
              className={`sk-input ${errors.email ? 'is-invalid' : ''}`}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-err' : undefined}
            />
            {errors.email && (
              <p id="login-email-err" className="sk-field__error">
                {errors.email}
              </p>
            )}
          </div>
          <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" error={errors.password} />
          <Button type="submit" variant="primary" size="lg" icon={LogIn} className="sk-w-100">
            Check and continue
          </Button>
          <Button variant="secondary" size="lg" className="sk-w-100" disabled aria-describedby="google-note">
            Continue with Google
          </Button>
          <p id="google-note" className="sk-subtle sk-text-center">
            Google sign-in needs OAuth set up on a server (Phase 2).
          </p>
        </form>
      )}
      <p className="sk-auth__switch">
        New to SK? <Link className="sk-link" to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
