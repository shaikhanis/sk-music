import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, Check, CheckCheck, LogIn, Trash2, Users, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { authActions } from '../../features/auth/authSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { api } from '../../services/api/client.js';
import { FormAlert } from '../auth/authShared.jsx';

const when = (iso) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const ICONS = { family_invite: Users, family_join: Users };
/** Notification links are in-app paths only. */
const safeLink = (link) => (typeof link === 'string' && /^\/(?!\/)[\w\-/?=&.%]*$/.test(link) && link !== '/notifications' ? link : null);

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const auth = useSelector((s) => s.auth);
  return (
    <div className="sk-page sk-page--narrow">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Inbox</p>
        <h1 className="sk-page-head__title">Notifications</h1>
      </header>
      {auth.status === 'checking' && <p className="sk-subtle" role="status">Checking your account…</p>}
      {auth.status === 'guest' && (
        <EmptyState
          icon={BellOff}
          title="Notifications need an account"
          action={
            auth.server !== false && (
              <Button variant="primary" icon={LogIn} to="/login?next=/notifications">
                Sign in
              </Button>
            )
          }
        >
          {auth.server === false ? 'Accounts are not available in this deployment.' : 'Family invitations and updates appear here once you sign in.'}
        </EmptyState>
      )}
      {auth.status === 'signedIn' && <Inbox />}
    </div>
  );
}

function Inbox() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    api('/notifications')
      .then((r) => {
        setData(r);
        setError('');
        dispatch(authActions.setUnread(r.unread));
      })
      .catch((err) => setError(err.message));
  }, [dispatch]);
  useEffect(load, [load]);

  const act = async (id, fn, done) => {
    setBusy(id);
    try {
      await fn();
      if (done) done();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    } finally {
      setBusy(null);
      load();
    }
  };
  const markRead = (n) => act(n.id, () => api(`/notifications/${n.id}/read`, { method: 'POST' }));
  const remove = (n) => act(n.id, () => api(`/notifications/${n.id}`, { method: 'DELETE' }));
  const respond = (n, answer) =>
    act(
      n.id,
      async () => {
        await api(`/family/invitations/${n.data.invitationId}/${answer}`, { method: 'POST' });
        await api(`/notifications/${n.id}/read`, { method: 'POST' });
      },
      () => {
        dispatch(showToast(answer === 'accept' ? 'You joined the family room' : 'Invitation declined', 'success'));
        if (answer === 'accept') navigate('/family');
      },
    );

  if (error) return <FormAlert>{error}</FormAlert>;
  if (!data) return <p className="sk-subtle" role="status">Loading notifications…</p>;
  if (!data.items.length) return <EmptyState icon={Bell} title="You’re all caught up">Family invitations and updates will appear here.</EmptyState>;

  return (
    <>
      <div className="sk-settings-actions">
        <Button variant="secondary" icon={CheckCheck} disabled={!data.unread} onClick={() => act('all', () => api('/notifications/read-all', { method: 'POST' }))}>
          Mark all as read
        </Button>
      </div>
      <ul className="sk-notice-list" aria-label="Notifications">
        {data.items.map((n) => {
          const Icon = ICONS[n.type] ?? Bell;
          const invite = n.type === 'family_invite' && n.data?.invitationId && !n.read;
          return (
            <li key={n.id} className={`sk-notice ${n.read ? '' : 'is-unread'}`}>
              <Icon size={20} aria-hidden="true" />
              <div className="sk-notice__text">
                <strong>
                  {n.title}
                  {!n.read && <span className="sk-pill">New</span>}
                </strong>
                {n.body && <span className="sk-muted">{n.body}</span>}
                <span className="sk-subtle">{when(n.at)}</span>
                {invite && (
                  <div className="sk-notice__actions">
                    <Button variant="primary" size="sm" icon={Check} disabled={busy === n.id} onClick={() => respond(n, 'accept')}>
                      Accept
                    </Button>
                    <Button variant="secondary" size="sm" icon={X} disabled={busy === n.id} onClick={() => respond(n, 'decline')}>
                      Decline
                    </Button>
                  </div>
                )}
                {!invite && safeLink(n.link) && (
                  <div className="sk-notice__actions">
                    <Button variant="ghost" size="sm" to={safeLink(n.link)} onClick={() => !n.read && markRead(n)}>
                      Open
                    </Button>
                  </div>
                )}
              </div>
              {!n.read && !invite && <IconButton icon={Check} size="sm" label={`Mark “${n.title}” as read`} onClick={() => markRead(n)} disabled={busy === n.id} />}
              <IconButton icon={Trash2} size="sm" label={`Delete “${n.title}”`} onClick={() => remove(n)} disabled={busy === n.id} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
