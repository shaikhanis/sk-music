import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogIn, LogOut, MonitorSmartphone, Save, Trash2, UserPlus, UserRound } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { logout, updateProfile } from '../../features/auth/authSlice.js';
import { endLocalSession } from '../../features/auth/accountSync.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { maskEmail } from '../../utils/privacy.js';
import { FormAlert, PasswordField, StrengthMeter, TextField } from '../auth/authShared.jsx';
import { passwordProblem } from '../auth/authUtils.js';

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export default function AccountSettingsPage() {
  useDocumentTitle('Account settings');
  const auth = useSelector((s) => s.auth);
  if (auth.status === 'checking') return <p className="sk-subtle" role="status">Checking your account…</p>;
  if (auth.status !== 'signedIn') {
    return (
      <EmptyState
        icon={UserRound}
        title={auth.server === false ? 'Accounts are not available in this deployment' : 'You are using SK as a guest'}
        action={
          auth.server === false ? null : (
            <div className="sk-settings-actions">
              <Button variant="primary" icon={LogIn} to="/login?next=/settings/account">
                Sign in
              </Button>
              <Button variant="secondary" icon={UserPlus} to="/register?next=/settings/account">
                Create account
              </Button>
            </div>
          )
        }
      >
        {auth.server === false ? 'Your library is kept on this device.' : 'Sign in to keep your library, playlists and family room in sync across devices.'}
      </EmptyState>
    );
  }
  return (
    <>
      <ProfileSection user={auth.user} />
      <PasswordSection />
      <DevicesSection />
      <DeleteSection />
    </>
  );
}

function ProfileSection({ user }) {
  const dispatch = useDispatch();
  const [name, setName] = useState(user.displayName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a name.');
      return;
    }
    setError('');
    setBusy(true);
    const r = await dispatch(updateProfile({ displayName: name.trim() }));
    setBusy(false);
    if (updateProfile.fulfilled.match(r)) {
      dispatch(settingsActions.updateSettings({ displayName: r.payload.displayName }));
      dispatch(showToast('Profile saved', 'success'));
    } else setError(r.payload?.message ?? 'Could not save.');
  };
  return (
    <Section id="set-profile" title="Profile">
      <form className="sk-form" onSubmit={save} noValidate>
        <TextField id="acc-name" label="Display name" maxLength={60} autoComplete="nickname" value={name} onChange={setName} error={error} />
        <p className="sk-subtle">
          Signed in as <strong>{maskEmail(user.email)}</strong>
          {user.role === 'admin' && ' · Administrator'} · member since {new Date(user.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
        </p>
        <div className="sk-settings-actions">
          <Button type="submit" variant="primary" icon={Save} disabled={busy || name.trim() === user.displayName}>
            Save
          </Button>
        </div>
      </form>
    </Section>
  );
}

function PasswordSection() {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const save = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.current) next.current = 'Enter your current password.';
    const p = passwordProblem(form.next);
    if (p) next.next = p;
    if (form.confirm !== form.next) next.confirm = 'Passwords do not match.';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await api('/users/me/password', { method: 'PATCH', body: { currentPassword: form.current, newPassword: form.next } });
      setForm({ current: '', next: '', confirm: '' });
      dispatch(showToast('Password changed. Other devices were signed out.', 'success'));
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section id="set-password" title="Password" description="Changing it signs out every other device.">
      <form className="sk-form" onSubmit={save} noValidate>
        <FormAlert>{formError}</FormAlert>
        <PasswordField id="acc-current" label="Current password" value={form.current} onChange={(v) => set({ current: v })} autoComplete="current-password" error={errors.current} />
        <PasswordField id="acc-new" label="New password" value={form.next} onChange={(v) => set({ next: v })} autoComplete="new-password" error={errors.next} describedBy="acc-strength" />
        <StrengthMeter id="acc-strength" password={form.next} />
        <PasswordField id="acc-confirm" label="Confirm new password" value={form.confirm} onChange={(v) => set({ confirm: v })} autoComplete="new-password" error={errors.confirm} />
        <div className="sk-settings-actions">
          <Button type="submit" variant="primary" icon={KeyRound} disabled={busy}>
            {busy ? 'Saving…' : 'Change password'}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function DevicesSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api('/auth/sessions')
      .then((list) => {
        setSessions(list);
        setError('');
      })
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  const revoke = async (id) => {
    try {
      await api(`/auth/sessions/${id}`, { method: 'DELETE' });
      dispatch(showToast('Device signed out', 'success'));
      load();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    }
  };
  const revokeOthers = async () => {
    try {
      const r = await api('/auth/sessions', { method: 'DELETE' });
      dispatch(showToast(`${r.revoked} other ${r.revoked === 1 ? 'device' : 'devices'} signed out`, 'success'));
      load();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    }
  };
  const signOut = async () => {
    await dispatch(logout());
    navigate('/');
  };

  return (
    <Section id="set-devices" title="Signed-in devices" description="Sessions last 30 days from last use. SK stores a browser and system label only, never your IP address.">
      <FormAlert>{error}</FormAlert>
      {!sessions && !error && <p className="sk-subtle" role="status">Loading devices…</p>}
      {sessions && (
        <ul className="sk-device-list">
          {sessions.map((d) => (
            <li key={d.id} className="sk-device">
              <MonitorSmartphone size={20} aria-hidden="true" />
              <div className="sk-device__text">
                <strong>
                  {d.device}
                  {d.current && <span className="sk-pill">This device</span>}
                </strong>
                <span className="sk-subtle">
                  Signed in {when(d.createdAt)} · last active {when(d.lastUsedAt)}
                </span>
              </div>
              {!d.current && (
                <Button variant="ghost" size="sm" onClick={() => revoke(d.id)} aria-label={`Sign out ${d.device}, signed in ${when(d.createdAt)}`}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="sk-settings-actions">
        <Button variant="secondary" icon={LogOut} onClick={revokeOthers} disabled={!sessions || sessions.length < 2}>
          Sign out all other devices
        </Button>
        <Button variant="secondary" icon={LogOut} onClick={signOut}>
          Sign out of this device
        </Button>
      </div>
    </Section>
  );
}

function DeleteSection() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOpen(false);
    setPassword('');
    setConfirm('');
    setError('');
  };
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/users/me', { method: 'DELETE', body: { password, confirm } });
      endLocalSession(dispatch);
      dispatch(showToast('Your account and its data were deleted.', 'success'));
      navigate('/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Section id="delete-account" title="Delete account" description="Erases your account, library, playlists, history, notifications and family membership. Family rooms you own are deleted for everyone. This cannot be undone.">
      <div className="sk-settings-actions">
        <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </div>
      <Modal
        open={open}
        onClose={close}
        title="Delete your SK account?"
        description="Download your data first from Privacy settings if you want a copy."
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="danger" icon={Trash2} onClick={remove} disabled={busy || !password || confirm !== 'DELETE'}>
              {busy ? 'Deleting…' : 'Delete permanently'}
            </Button>
          </>
        }
      >
        <div className="sk-form">
          <FormAlert>{error}</FormAlert>
          <PasswordField id="del-password" label="Your password" value={password} onChange={setPassword} autoComplete="current-password" />
          <TextField id="del-confirm" label="Type DELETE to confirm" value={confirm} onChange={setConfirm} autoComplete="off" maxLength={6} />
        </div>
      </Modal>
    </Section>
  );
}
