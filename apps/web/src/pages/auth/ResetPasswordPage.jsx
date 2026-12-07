import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { AuthLayout, FormAlert, PasswordField, StrengthMeter } from './authShared.jsx';
import { passwordProblem, useAuthState } from './authUtils.js';

const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/;

export default function ResetPasswordPage() {
  useDocumentTitle('Choose a new password');
  const { server } = useAuthState();
  const [params, setParams] = useSearchParams();
  // Read the one-time token once, then remove it from the address bar (and so from history and
  // any Referer header) as soon as possible.
  const [token] = useState(() => params.get('token') ?? '');
  useEffect(() => {
    if (params.has('token')) setParams({}, { replace: true });
  }, [params, setParams]);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    const pw = passwordProblem(password);
    if (pw) next.password = pw;
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      setDone(await api('/auth/reset-password', { method: 'POST', body: { token, password }, token: null, noRetry: true }));
      setPassword('');
      setConfirm('');
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!TOKEN_RE.test(token)) {
    return (
      <AuthLayout title="Choose a new password" subtitle="This page needs the link from your reset email.">
        <EmptyState icon={KeyRound} title="Reset link missing or incomplete" action={<Button variant="primary" to="/forgot-password">Ask for a new link</Button>}>
          Open the link from the email again, or ask for a new one.
        </EmptyState>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="After this, you’ll be signed out everywhere and can sign in with the new password.">
      {done ? (
        <div className="sk-auth__result" role="status">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p>
            <strong>{done.message}</strong>
          </p>
          <div className="sk-form__actions">
            <Button variant="primary" to="/login">
              Sign in
            </Button>
          </div>
        </div>
      ) : (
        <form className="sk-form" onSubmit={submit} noValidate aria-busy={busy}>
          <FormAlert>
            {formError}
            {formError && (
              <>
                {' '}
                <Link className="sk-link" to="/forgot-password">
                  Ask for a new link
                </Link>
              </>
            )}
          </FormAlert>
          <PasswordField id="reset-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" error={errors.password} describedBy="reset-strength" />
          <StrengthMeter id="reset-strength" password={password} />
          <PasswordField id="reset-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" error={errors.confirm} />
          <Button type="submit" variant="primary" size="lg" icon={KeyRound} className="sk-w-100" disabled={busy || server === false}>
            {busy ? 'Saving…' : 'Save new password'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
