import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { register } from '../../features/auth/authSlice.js';
import { AuthLayout, FormAlert, PasswordField, RedirectIfSignedIn, StrengthMeter, TextField } from './authShared.jsx';
import { EMAIL_RE, fieldErrors, passwordProblem, safeNext, useAuthState } from './authUtils.js';
import { ImportGuestChoice } from './ImportGuestChoice.jsx';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  return (
    <RedirectIfSignedIn>
      <RegisterForm />
    </RedirectIfSignedIn>
  );
}

function RegisterForm() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { server } = useAuthState();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', terms: false, importGuest: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = 'Enter a name.';
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'Enter a valid email address.';
    const pw = passwordProblem(form.password);
    if (pw) next.password = pw;
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match.';
    if (!form.terms) next.terms = 'Please accept to continue.';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    const result = await dispatch(register({ displayName: form.name.trim(), email: form.email.trim(), password: form.password, importGuest: form.importGuest }));
    setBusy(false);
    if (register.fulfilled.match(result)) {
      navigate(safeNext(search), { replace: true });
      return;
    }
    const fe = fieldErrors(result.payload);
    setErrors({ name: fe.displayName, email: fe.email, password: fe.password });
    setFormError(result.payload?.message ?? 'Could not create the account. Try again.');
  };

  return (
    <AuthLayout title="Create your SK account" subtitle="One account for your library, playlists and family room.">
      <form className="sk-form" onSubmit={submit} noValidate aria-busy={busy}>
        <FormAlert>{formError}</FormAlert>
        <TextField id="reg-name" label="Display name" autoComplete="nickname" maxLength={60} value={form.name} onChange={(v) => set({ name: v })} error={errors.name} />
        <TextField id="reg-email" label="Email" type="email" autoComplete="email" inputMode="email" maxLength={254} value={form.email} onChange={(v) => set({ email: v })} error={errors.email} />
        <PasswordField id="reg-password" label="Password" value={form.password} onChange={(v) => set({ password: v })} autoComplete="new-password" error={errors.password} describedBy="reg-strength" />
        <StrengthMeter id="reg-strength" password={form.password} />
        <PasswordField id="reg-confirm" label="Confirm password" value={form.confirm} onChange={(v) => set({ confirm: v })} autoComplete="new-password" error={errors.confirm} />
        <ImportGuestChoice id="reg-import" checked={form.importGuest} onChange={(v) => set({ importGuest: v })} />
        <div className="sk-check">
          <input id="reg-terms" type="checkbox" checked={form.terms} onChange={(e) => set({ terms: e.target.checked })} aria-invalid={Boolean(errors.terms)} aria-describedby={errors.terms ? 'reg-terms-err' : undefined} />
          <label htmlFor="reg-terms">
            I agree that SK stores my email, display name, library and listening history to run my account. I can export or delete it any time in <Link className="sk-link" to="/settings/privacy">Privacy settings</Link>.
          </label>
        </div>
        {errors.terms && (
          <p id="reg-terms-err" className="sk-field__error">
            {errors.terms}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" icon={UserPlus} className="sk-w-100" disabled={busy || server === false}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="sk-auth__switch">
        Already have an account? <Link className="sk-link" to={`/login${search}`}>Sign in</Link>
      </p>
    </AuthLayout>
  );
}
