import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { DemoBadge, Switch } from '../../components/ui/Primitives.jsx';
import { adminActions, FEATURE_FLAGS } from '../../features/admin/adminSlice.js';
import { catalogue, engine } from '../../services/engine.js';
import { maskEmail } from '../../utils/privacy.js';

// Fictional sample accounts on the reserved example.com domain. Never real people.
const SAMPLE_USERS = [
  { id: 'u-1001', name: 'Sample Listener A', email: 'listener.a@example.com', role: 'listener', status: 'active', joined: '2026-03-14' },
  { id: 'u-1002', name: 'Sample Listener B', email: 'listener.b@example.com', role: 'listener', status: 'active', joined: '2026-05-02' },
  { id: 'u-1003', name: 'Sample Curator', email: 'curator@example.com', role: 'curator', status: 'active', joined: '2026-01-20' },
  { id: 'u-1004', name: 'Sample Admin', email: 'ops.admin@example.com', role: 'admin', status: 'mfa-required', joined: '2025-11-08' },
  { id: 'u-1005', name: 'Sample Listener C', email: 'listener.c@example.com', role: 'listener', status: 'suspended', joined: '2026-07-30' },
];

const SAMPLE_LOGS = [
  { id: 'e1', level: 'warn', source: 'web', message: 'Web Audio unavailable; fell back to silent timer', count: 3 },
  { id: 'e2', level: 'error', source: 'web', message: 'localStorage quota exceeded while saving library', count: 1 },
  { id: 'e3', level: 'info', source: 'assistant', message: 'Command rejected by schema: unknown intent', count: 14 },
];

const SAMPLE_API = [
  { route: 'GET /api/v1/music/search', p95: '—', errors: '—', note: 'Needs the SK server' },
  { route: 'GET /api/v1/music/tracks/:id', p95: '—', errors: '—', note: 'Needs the SK server' },
  { route: 'POST /api/v1/ai/interpret', p95: '—', errors: '—', note: 'Needs the SK server' },
  { route: 'POST /api/v1/auth/login', p95: '—', errors: '—', note: 'Needs the SK server' },
];

function Sample() {
  return <DemoBadge>Sample data</DemoBadge>;
}

export function AdminOverview() {
  const stats = catalogue.stats();
  const flags = useSelector((s) => s.admin.flags);
  const open = useSelector((s) => s.admin.moderation.filter((m) => m.status === 'open').length);
  const tiles = [
    ['Tracks', stats.tracks, '/admin/catalogue'],
    ['Films', stats.movies, '/admin/catalogue'],
    ['Artists with songs', stats.artists, '/admin/catalogue'],
    ['Providers active', engine.registry.active().length, '/admin/providers'],
    ['Open moderation items', open, '/admin/moderation'],
    ['Flags on', Object.values(flags).filter(Boolean).length, '/admin/flags'],
  ];
  return (
    <Section id="adm-overview" title="Overview" description="Live numbers from the demo catalogue and this browser’s settings.">
      <div className="sk-kpis">
        {tiles.map(([label, value, to]) => (
          <Link key={label} to={to} className="sk-kpi">
            <span className="sk-kpi__value">{value}</span>
            <span className="sk-kpi__label">{label}</span>
          </Link>
        ))}
      </div>
    </Section>
  );
}

export function AdminUsers() {
  return (
    <Section id="adm-users" title="Users" description="Emails are masked by default (DPDP Act data minimisation). Revealing them needs an audited reason in production.">
      <Sample />
      <div className="sk-table-wrap">
        <table className="sk-table">
          <caption className="visually-hidden">Sample users</caption>
          <thead>
            <tr>
              <th scope="col">User</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Joined</th>
            </tr>
          </thead>
          <tbody>
            {SAMPLE_USERS.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>
                  <code>{maskEmail(u.email)}</code>
                </td>
                <td>{u.role}</td>
                <td>
                  <span className={`sk-status sk-status--${u.status}`}>{u.status.replace('-', ' ')}</span>
                </td>
                <td>{u.joined}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function AdminProviders() {
  const providers = engine.registry.list();
  return (
    <Section id="adm-providers" title="Music providers" description="Every source declares its capabilities. The player reads them; no component is hard-wired to a provider.">
      <div className="sk-provider-list">
        {providers.map((p) => (
          <article key={p.id} className="sk-card sk-provider">
            <header className="sk-provider__head">
              <h3 className="sk-card__title">{p.name}</h3>
              <span className={`sk-status sk-status--${p.status}`}>{p.status === 'active' ? 'Active' : `Planned · Phase ${p.phase}`}</span>
            </header>
            <p className="sk-muted">{p.compliance}</p>
            <dl className="sk-provider__caps">
              {Object.entries(p.capabilities).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{String(v)}</dd>
                </div>
              ))}
            </dl>
            {p.requirements.length > 0 && (
              <>
                <h4 className="sk-provider__req-title">Needs before launch</h4>
                <ul className="sk-provider__req">
                  {p.requirements.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </>
            )}
          </article>
        ))}
      </div>
    </Section>
  );
}

export function AdminCatalogue() {
  const stats = catalogue.stats();
  const rows = [
    ['Missing composer credit', stats.missingComposer],
    ['Missing lyricist credit', stats.missingLyricist],
    ['Missing year', stats.missingYear],
  ];
  return (
    <Section id="adm-catalogue" title="Catalogue health & attribution" description="Credits that could not be verified are left blank instead of guessed. This list is computed live.">
      <dl className="sk-stats">
        {[
          ['Tracks', stats.tracks],
          ['Films with songs', stats.movies],
          ['Albums', stats.albums],
          ['People credited', stats.people],
          ['Editorial playlists', stats.playlists],
          ['Languages', stats.languages],
        ].map(([k, v]) => (
          <div key={k} className="sk-stats__item">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {rows.map(([label, ids]) => (
        <details key={label} className="sk-details">
          <summary>
            {label}: <strong>{ids.length}</strong>
          </summary>
          {ids.length ? (
            <ul className="sk-pill-list">
              {catalogue.getTracks(ids).map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          ) : (
            <p className="sk-muted">None.</p>
          )}
        </details>
      ))}
      <p className="sk-subtle">Every demo track is marked streaming: false and download: false; the contract validator rejects anything else.</p>
    </Section>
  );
}

export function AdminModeration() {
  const dispatch = useDispatch();
  const items = useSelector((s) => s.admin.moderation);
  return (
    <Section id="adm-mod" title="Moderation queue">
      <Sample />
      <ul className="sk-mod-list">
        {items.map((m) => (
          <li key={m.id} className="sk-card sk-mod">
            <div className="sk-mod__text">
              <strong>{m.type}</strong>
              <span>{m.detail}</span>
              <span className="sk-subtle">Reported by {m.reporter}</span>
            </div>
            <span className={`sk-status sk-status--${m.status}`}>{m.status}</span>
            {m.status === 'open' ? (
              <div className="sk-mod__actions">
                <Button size="sm" onClick={() => dispatch(adminActions.setModerationStatus({ id: m.id, status: 'resolved' }))}>
                  Resolve
                </Button>
                <Button size="sm" variant="ghost" onClick={() => dispatch(adminActions.setModerationStatus({ id: m.id, status: 'dismissed' }))}>
                  Dismiss
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => dispatch(adminActions.setModerationStatus({ id: m.id, status: 'open' }))}>
                Reopen
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function AdminFlags() {
  const dispatch = useDispatch();
  const flags = useSelector((s) => s.admin.flags);
  return (
    <Section id="adm-flags" title="Feature flags" description="These switches change this browser only; they are not stored on the server. Locked features cannot be turned on until their dependencies exist.">
      {FEATURE_FLAGS.map((f) => (
        <Switch
          key={f.id}
          label={`${f.label}${f.locked ? ' · Locked' : ''}`}
          description={f.locked ? `${f.description} ${f.locked}` : f.description}
          checked={!f.locked && Boolean(flags[f.id])}
          disabled={Boolean(f.locked)}
          onChange={() => dispatch(adminActions.toggleFlag(f.id))}
        />
      ))}
    </Section>
  );
}

export function AdminLogs() {
  return (
    <Section id="adm-logs" title="Error logs" description="Phase 1 has no server, so nothing is collected. These are examples of what the Phase 2 log view will show (no personal data is logged).">
      <Sample />
      <div className="sk-table-wrap">
        <table className="sk-table">
          <caption className="visually-hidden">Sample error log</caption>
          <thead>
            <tr>
              <th scope="col">Level</th>
              <th scope="col">Source</th>
              <th scope="col">Message</th>
              <th scope="col">Count</th>
            </tr>
          </thead>
          <tbody>
            {SAMPLE_LOGS.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className={`sk-status sk-status--${l.level}`}>{l.level}</span>
                </td>
                <td>{l.source}</td>
                <td>{l.message}</td>
                <td>{l.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function AdminApi() {
  return (
    <Section id="adm-api" title="API monitoring" description="There is no API in Phase 1. These are the planned endpoints that this view will monitor.">
      <Sample />
      <div className="sk-table-wrap">
        <table className="sk-table">
          <caption className="visually-hidden">Planned API endpoints</caption>
          <thead>
            <tr>
              <th scope="col">Route</th>
              <th scope="col">p95 latency</th>
              <th scope="col">Error rate</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {SAMPLE_API.map((r) => (
              <tr key={r.route}>
                <td>
                  <code>{r.route}</code>
                </td>
                <td>{r.p95}</td>
                <td>{r.errors}</td>
                <td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
