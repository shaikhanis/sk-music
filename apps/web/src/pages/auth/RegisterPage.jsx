import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { AuthLayout, EMAIL_RE, PasswordField, passwordStrength } from './authShared.jsx';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', terms: false });
  const [errors, setErrors] = useState({});
  const [checked, setChecked] = useState(false);
  const strength = passwordStrength(form.password);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const submit = (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Enter at least 2 characters.';
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (form.password.length < 10) next.password = 'Use at least 10 characters.';
    else if (strength.score < 3) next.password = 'Add upper and lower case letters, a number or a symbol.';
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match.';
    if (!form.terms) next.terms = 'Please accept to continue.';
    setErrors(next);
    if (Object.keys(next).length) return;
    // Phase 1: nothing is sent or stored. Clear secrets from component state.
    setForm((f) => ({ ...f, password: '', confirm: '' }));
    setChecked(true);
  };

  const field = (key, label, props = {}) => (
    <div className="sk-field">
      <label className="sk-field__label" htmlFor={`reg-${key}`}>
        {label}
      </label>
      <input
        id={`reg-${key}`}
        className={`sk-input ${errors[key] ? 'is-invalid' : ''}`}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `reg-${key}-err` : undefined}
        {...props}
      />
      {errors[key] && (
        <p id={`reg-${key}-err`} className="sk-field__error">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <AuthLayout title="Create your SK account" subtitle="One account for your library, family room and mixes.">
      {checked ? (
        <div className="sk-auth__result" role="status">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p>
            <strong>Everything checks out.</strong> No account was created because registration is not live in Phase 1. Your password was cleared from the form and never left this page.
          </p>
          <div className="sk-form__actions">
            <Button variant="primary" to="/">
              Continue as guest
            </Button>
          </div>
        </div>
      ) : (
        <form className="sk-form" onSubmit={submit} noValidate>
          {field('name', 'Display name', { autoComplete: 'nickname', maxLength: 40 })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email', inputMode: 'email', maxLength: 254 })}
          <PasswordField id="reg-password" label="Password" value={form.password} onChange={(v) => set({ password: v })} autoComplete="new-password" error={errors.password} describedBy="reg-strength" />
          <div className="sk-strength" id="reg-strength" aria-live="polite">
            <div className={`sk-strength__bar sk-strength__bar--${strength.score}`} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </div>
            <span className="sk-subtle">{form.password ? `Strength: ${strength.label}` : 'At least 10 characters, mixing letters, numbers and symbols.'}</span>
          </div>
          <PasswordField id="reg-confirm" label="Confirm password" value={form.confirm} onChange={(v) => set({ confirm: v })} autoComplete="new-password" error={errors.confirm} />
          <div className="sk-check">
            <input id="reg-terms" type="checkbox" checked={form.terms} onChange={(e) => set({ terms: e.target.checked })} aria-invalid={Boolean(errors.terms)} aria-describedby={errors.terms ? 'reg-terms-err' : undefined} />
            <label htmlFor="reg-terms">I understand SK Phase 1 is a demo and that no account will be created.</label>
          </div>
          {errors.terms && (
            <p id="reg-terms-err" className="sk-field__error">
              {errors.terms}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" icon={UserPlus} className="sk-w-100">
            Check details
          </Button>
          <Button variant="secondary" size="lg" className="sk-w-100" disabled aria-describedby="reg-google-note">
            Sign up with Google
          </Button>
          <p id="reg-google-note" className="sk-subtle sk-text-center">
            Google sign-up needs OAuth set up on a server (Phase 2).
          </p>
        </form>
      )}
      <p className="sk-auth__switch">
        Already have an account? <Link className="sk-link" to="/login">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
