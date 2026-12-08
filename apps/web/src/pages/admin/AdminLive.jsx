import { ProviderHealth } from './ProviderHealth.jsx';
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Check, ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/Primitives.jsx';
import { showToast } from '../../features/ui/uiSlice.js';
import { api } from '../../services/api/client.js';
import { FormAlert } from '../auth/authShared.jsx';

const RUN_TONE = { succeeded: 'active', failed: 'suspended', skipped: 'planned', running: 'planned' };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** Loads an admin endpoint; `reload` re-fetches. Errors are shown, never swallowed. */
function useAdmin(path) {
  const [state, setState] = useState({ data: null, error: '' });
  const reload = useCallback(() => {
    api(path)
      .then((data) => setState({ data, error: '' }))
      .catch((err) => setState({ data: null, error: err.message }));
  }, [path]);
  useEffect(reload, [reload]);
  return { ...state, reload };
}

function Loading({ error, children }) {
  if (error) return <FormAlert>{error}</FormAlert>;
  return children ?? <p className="sk-subtle" role="status">Loading…</p>;
}

function Pager({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="sk-settings-actions" aria-label="Pages">
      <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="sk-subtle">
        Page {page} of {pages} · {total} total
      </span>
      <Button size="sm" variant="ghost" iconRight={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export function LiveOverview() {
  const stats = useAdmin('/admin/stats');
  const [health, setHealth] = useState(null);
  useEffect(() => {
    // /health answers 503 with a body when degraded, so read it without the JSON-ok contract.
    fetch('/api/v1/health', { headers: { Accept: 'application/json' } })
      .then((r) => r.json())
      .then((b) => setHealth(b.data ?? null))
      .catch(() => setHealth({ status: 'unreachable' }));
  }, []);
  const s = stats.data;
  const tiles = s
    ? [
        ['Accounts', s.users],
        ['New this week', s.newUsersWeek],
        ['Admins', s.admins],
        ['Suspended', s.suspended],
        ['Active sessions', s.activeSessions],
        ['Playlists', s.playlists],
        ['Family groups', s.families],
        ['Plays this week', s.playsWeek],
      ]
    : [];
  return (
    <>
      <Section id="adm-health" title="Service health">
        {health ? (
          <p className="sk-muted">
            Status <strong>{health.status}</strong>
            {health.db && ` · database ${health.db}`}
            {health.ai && ` · assistant: ${health.ai === 'openai' ? 'OpenAI' : 'on-device rules'}`}
            {health.email !== undefined && ` · email ${health.email ? 'configured' : 'not configured'}`}
            {health.uptimeSeconds !== undefined && ` · up ${Math.round(health.uptimeSeconds / 60)} min`}
          </p>
        ) : (
          <p className="sk-subtle" role="status">
            Checking…
          </p>
        )}
      </Section>
      <Section id="adm-overview" title="Overview" description="Live numbers from the SK database.">
        <Loading error={stats.error}>
          {s && (
            <>
              <div className="sk-kpis">
                {tiles.map(([label, value]) => (
                  <div key={label} className="sk-kpi">
                    <span className="sk-kpi__value">{value}</span>
                    <span className="sk-kpi__label">{label}</span>
                  </div>
                ))}
              </div>
              <h3 className="sk-card__title sk-mt-2">Most played this week</h3>
              {s.topTracks.length ? (
                <ol className="sk-activity">
                  {s.topTracks.map((t) => (
                    <li key={t.trackId} className="sk-activity__item">
                      <span>{t.title}</span>
                      <span className="sk-subtle">{t.plays} plays</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="sk-muted">No plays recorded this week.</p>
              )}
            </>
          )}
        </Loading>
      </Section>
    </>
  );
}

export function LiveUsers() {
  const dispatch = useDispatch();
  const myId = useSelector((s) => s.auth.user?.id);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const users = useAdmin(`/admin/users?page=${page}&limit=25${query ? `&q=${encodeURIComponent(query)}` : ''}`);

  const update = async (u, changes, label) => {
    try {
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body: changes });
      dispatch(showToast(`${u.displayName}: ${label}. Their sessions were signed out.`, 'success'));
      users.reload();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    }
  };

  return (
    <Section id="adm-users" title="Users" description="Emails are masked (DPDP data minimisation). Role and status changes sign the user out everywhere and are written to the audit log.">
      <form
        className="sk-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(q.trim());
        }}
      >
        <label className="visually-hidden" htmlFor="adm-user-q">
          Search users by name or email prefix
        </label>
        <input id="adm-user-q" className="sk-input" placeholder="Name or start of email" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} />
        <Button type="submit" icon={Search}>
          Search
        </Button>
      </form>
      <Loading error={users.error}>
        {users.data && (
          <>
            <div className="sk-table-wrap">
              <table className="sk-table">
                <caption className="visually-hidden">Accounts</caption>
                <thead>
                  <tr>
                    <th scope="col">User</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Last sign-in</th>
                  </tr>
                </thead>
                <tbody>
                  {users.data.items.map((u) => {
                    const self = u.id === myId;
                    return (
                      <tr key={u.id}>
                        <td>
                          {u.displayName}
                          {self && ' (you)'}
                        </td>
                        <td>
                          <code>{u.email}</code>
                        </td>
                        <td>
                          <label className="visually-hidden" htmlFor={`role-${u.id}`}>
                            Role for {u.displayName}
                          </label>
                          <select id={`role-${u.id}`} className="sk-select sk-select--sm" value={u.role} disabled={self} onChange={(e) => update(u, { role: e.target.value }, `role set to ${e.target.value}`)}>
                            <option value="user">user</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td>
                          <label className="visually-hidden" htmlFor={`status-${u.id}`}>
                            Status for {u.displayName}
                          </label>
                          <select id={`status-${u.id}`} className="sk-select sk-select--sm" value={u.status} disabled={self} onChange={(e) => update(u, { status: e.target.value }, e.target.value)}>
                            <option value="active">active</option>
                            <option value="suspended">suspended</option>
                          </select>
                        </td>
                        <td>{when(u.createdAt)}</td>
                        <td>{when(u.lastLoginAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!users.data.items.length && <p className="sk-muted">No accounts match.</p>}
            <Pager page={users.data.page} limit={users.data.limit} total={users.data.total} onPage={setPage} />
          </>
        )}
      </Loading>
    </Section>
  );
}

export function LiveProviders() {
  const dispatch = useDispatch();
  const providers = useAdmin('/admin/providers');
  const [running, setRunning] = useState(false);
  const p = providers.data;
  const run = async () => {
    setRunning(true);
    try {
      const r = await api('/admin/jobs/sync-releases', { method: 'POST' });
      dispatch(showToast(r.message ?? `Sync finished: ${r.status}`, r.status === 'failed' ? 'error' : 'success'));
      providers.reload();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    } finally {
      setRunning(false);
    }
  };
  const rows = p
    ? [
        ['YouTube search (Data API)', p.youtube.search ? 'configured' : 'not configured — set YOUTUBE_API_KEY'],
        ['YouTube embedded player', 'available (no key needed)'],
        ['Jamendo licensed audio', p.jamendo.search ? 'configured' : 'not configured — set JAMENDO_CLIENT_ID'],
        ['Email (password reset)', p.email ? 'configured' : 'not configured — set RESEND_API_KEY and EMAIL_FROM'],
        ['Assistant interpretation', p.ai === 'openai' ? 'OpenAI (validated actions only)' : 'on-device rules — set OPENAI_API_KEY to use OpenAI'],
        ['Scheduled jobs', p.cron ? 'CRON_SECRET set' : 'not configured — set CRON_SECRET'],
      ]
    : [];
  return (
    <>
      <Section id="adm-providers" title="Providers and integrations" description="Configuration is reported as yes/no only; keys never leave the server.">
        <Loading error={providers.error}>
          {p && (
            <dl className="sk-stats">
              {rows.map(([k, v]) => (
                <div key={k} className="sk-stats__item">
                  <dt className="sk-subtle">{k}</dt>
                  <dd className="sk-text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </Loading>
      </Section>
      <ProviderHealth />
      <Section id="adm-sync" title="New-release sync" description="Daily job: looks for new uploads on official artist and label channels and queues them for review. Runs by Vercel Cron, or on demand here.">
        <div className="sk-settings-actions">
          <Button icon={RefreshCw} onClick={run} disabled={running}>
            {running ? 'Running…' : 'Run now'}
          </Button>
        </div>
        {p &&
          (p.syncRuns.length ? (
            <div className="sk-table-wrap">
              <table className="sk-table">
                <caption className="visually-hidden">Recent sync runs</caption>
                <thead>
                  <tr>
                    <th scope="col">Started</th>
                    <th scope="col">Status</th>
                    <th scope="col">Added</th>
                    <th scope="col">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {p.syncRuns.map((r) => (
                    <tr key={r.startedAt}>
                      <td>{when(r.startedAt)}</td>
                      <td>
                        <span className={`sk-status sk-status--${RUN_TONE[r.status] ?? 'planned'}`}>{r.status}</span>
                      </td>
                      <td>{r.added ?? 0}</td>
                      <td>{r.message ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="sk-muted">No sync has run yet.</p>
          ))}
      </Section>
    </>
  );
}

export function LiveCatalogue() {
  const dispatch = useDispatch();
  const cat = useAdmin('/admin/catalogue');
  const review = async (t, status) => {
    try {
      await api(`/admin/catalogue/${encodeURIComponent(t.trackId)}`, { method: 'PATCH', body: { status } });
      dispatch(showToast(`“${t.title}” ${status}`, 'success'));
      cat.reload();
    } catch (err) {
      dispatch(showToast(err.message, 'error'));
    }
  };
  const c = cat.data;
  return (
    <Section id="adm-catalogue" title="Catalogue review" description="Tracks found by the sync job wait here. Only approved tracks appear in New Releases.">
      <Loading error={cat.error}>
        {c && (
          <>
            <p className="sk-muted">
              Editorial catalogue: {c.editorial.tracks} songs · {c.editorial.artists} artists · {c.editorial.movies} films.{' '}
              {c.stored.length ? `Stored provider tracks: ${c.stored.map((s) => `${s.count} ${s.source}/${s.review}`).join(', ')}.` : 'No provider tracks stored yet.'}
            </p>
            {c.pending.length ? (
              <ul className="sk-notice-list">
                {c.pending.map((t) => (
                  <li key={t.trackId} className="sk-notice">
                    <div className="sk-notice__text">
                      <strong>{t.title}</strong>
                      <span className="sk-subtle">
                        {t.artist}
                        {t.channel && ` · channel: ${t.channel}`} · found {when(t.syncedAt)}
                      </span>
                      <div className="sk-notice__actions">
                        <Button size="sm" variant="primary" icon={Check} onClick={() => review(t, 'approved')}>
                          Approve
                        </Button>
                        <Button size="sm" icon={X} onClick={() => review(t, 'rejected')}>
                          Reject
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Check} title="Nothing waiting for review" />
            )}
          </>
        )}
      </Loading>
    </Section>
  );
}

const AUDIT_ACTIONS = [
  '',
  'auth.login',
  'auth.login_failed',
  'auth.locked',
  'auth.refresh_reuse_detected',
  'auth.password_reset_requested',
  'auth.password_reset',
  'auth.session_revoked',
  'user.password_changed',
  'user.deleted',
  'admin.user_updated',
  'admin.catalogue_review',
  'admin.sync_triggered',
  'family.created',
  'family.joined',
  'family.deleted',
];

export function LiveAudit() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const log = useAdmin(`/admin/audit?page=${page}&limit=50${action ? `&action=${encodeURIComponent(action)}` : ''}`);
  return (
    <Section id="adm-audit" title="Audit log" description="Security-relevant events. No passwords, tokens or full email addresses are recorded.">
      <div className="sk-inline-form">
        <label className="sk-field__label" htmlFor="adm-audit-action">
          Event
        </label>
        <select
          id="adm-audit-action"
          className="sk-select"
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
        >
          {AUDIT_ACTIONS.map((a) => (
            <option key={a || 'all'} value={a}>
              {a || 'All events'}
            </option>
          ))}
        </select>
      </div>
      <Loading error={log.error}>
        {log.data && (
          <>
            <div className="sk-table-wrap">
              <table className="sk-table">
                <caption className="visually-hidden">Audit events</caption>
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Event</th>
                    <th scope="col">Target</th>
                    <th scope="col">Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {log.data.items.map((a) => (
                    <tr key={a.id}>
                      <td>{when(a.at)}</td>
                      <td>
                        <code>{a.action}</code>
                      </td>
                      <td>{a.targetType ? `${a.targetType} ${String(a.targetId ?? '').slice(-6)}` : '—'}</td>
                      <td>{a.actorId ? `…${a.actorId.slice(-6)}` : 'anonymous'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!log.data.items.length && <p className="sk-muted">No events.</p>}
            <Pager page={log.data.page} limit={log.data.limit} total={log.data.total} onPage={setPage} />
          </>
        )}
      </Loading>
    </Section>
  );
}

export function LiveModeration() {
  return (
    <Section id="adm-moderation" title="Moderation and complaints">
      <EmptyState title="Not built yet: blocked on uploads">
        SK has no user-uploaded audio or public comments yet, so there is nothing for members to report. Reports, takedown requests and a complaints queue arrive together with personal uploads, which need private object storage, malware scanning and a copyright process. Catalogue review is under “Catalogue review”.
      </EmptyState>
    </Section>
  );
}
