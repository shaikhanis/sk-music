import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { login } from '../../features/auth/authSlice.js';
import { AuthLayout, FormAlert, PasswordField, RedirectIfSignedIn, TextField } from './authShared.jsx';
import { EMAIL_RE, safeNext, useAuthState } from './authUtils.js';
import { ImportGuestChoice } from './ImportGuestChoice.jsx';

export default function LoginPage() {
  useDocumentTitle('Sign in');
  return (
    <RedirectIfSignedIn>
      <LoginForm />
    </RedirectIfSignedIn>
  );
}

function LoginForm() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { server } = useAuthState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [importGuest, setImportGuest] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!EMAIL_RE.test(email.trim())) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    const result = await dispatch(login({ email: email.trim(), password, importGuest }));
    setBusy(false);
    setPassword('');
    if (login.fulfilled.match(result)) navigate(safeNext(search), { replace: true });
    else setFormError(result.payload?.message ?? 'Could not sign in. Try again.');
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to keep your library, playlists and family room in sync.">
      <form className="sk-form" onSubmit={submit} noValidate aria-busy={busy}>
        <FormAlert>{formError}</FormAlert>
        <TextField id="login-email" label="Email" type="email" autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={setEmail} error={errors.email} />
        <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" error={errors.password} />
        <p className="sk-text-end">
          <Link className="sk-link" to="/forgot-password">
            Forgot password?
          </Link>
        </p>
        <ImportGuestChoice id="login-import" checked={importGuest} onChange={setImportGuest} />
        <Button type="submit" variant="primary" size="lg" icon={LogIn} className="sk-w-100" disabled={busy || server === false}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="sk-auth__switch">
        New to SK? <Link className="sk-link" to={`/register${search}`}>Create an account</Link>
      </p>
    </AuthLayout>
  );
}
