import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, Send } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { AuthLayout, FormAlert, TextField } from './authShared.jsx';
import { EMAIL_RE, useAuthState } from './authUtils.js';

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const { server } = useAuthState();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!EMAIL_RE.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      setResult(await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() }, token: null, noRetry: true }));
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Reset your password" subtitle="We’ll email you a link that works for 30 minutes.">
      {result ? (
        <div className="sk-auth__result" role="status">
          <MailCheck size={28} aria-hidden="true" />
          <p>
            <strong>{result.message}</strong> Check your inbox and spam folder.
            {!result.emailConfigured && ' Note: email sending is not configured on this server yet, so no message will arrive. Ask the administrator to set it up.'}
          </p>
          <div className="sk-form__actions">
            <Button variant="primary" to="/login">
              Back to sign in
            </Button>
          </div>
        </div>
      ) : (
        <form className="sk-form" onSubmit={submit} noValidate aria-busy={busy}>
          <FormAlert>{formError}</FormAlert>
          <TextField id="forgot-email" label="Email" type="email" autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={setEmail} error={error} />
          <Button type="submit" variant="primary" size="lg" icon={Send} className="sk-w-100" disabled={busy || server === false}>
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
      <p className="sk-auth__switch">
        Remembered it? <Link className="sk-link" to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
