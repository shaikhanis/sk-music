import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { discoverApi } from '../../services/streams/streamsApi.js';

const NAMES = {
  itunes: 'Apple catalogue (metadata, artwork, previews)',
  wikipedia: 'Wikipedia / Wikimedia Commons (artist info, photos)',
  'itunes-charts': 'iTunes Store charts (trending)',
  archive: 'Internet Archive (free netlabel music)',
  youtube: 'YouTube Data API (search)',
  jamendo: 'Jamendo (licensed audio)',
};
const STATUS = { up: 'Up', degraded: 'Degraded', down: 'Down' };

/**
 * Live provider health from /api/health/providers: one small real request per provider, at most
 * every five minutes. Shows status and latency only; keys and upstream URLs never reach the browser.
 */
export function ProviderHealth() {
  const [state, setState] = useState({ status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    discoverApi.health().then((res) => live && setState(res.ok ? { status: 'ready', data: res.data } : { status: 'error', data: null }));
    return () => {
      live = false;
    };
  }, [attempt]);
  const data = state.data;
  return (
    <Section id="adm-health" title="Provider health" description="A real request to each provider, repeated at most every five minutes.">
      {state.status === 'loading' && <p className="sk-subtle">Checking providers…</p>}
      {state.status === 'error' && <p className="sk-subtle">The health check is not deployed here, or did not answer.</p>}
      {data && (
        <>
          <dl className="sk-stats">
            {data.providers.map((p) => (
              <div key={p.id} className="sk-stats__item">
                <dt className="sk-subtle">{NAMES[p.id] ?? p.id}</dt>
                <dd className="sk-text-sm">
                  <span className={`sk-health sk-health--${p.status}`}>{STATUS[p.status] ?? p.status}</span> · {p.latencyMs} ms{p.message ? ` · ${p.message}` : ''}
                </dd>
              </div>
            ))}
            {!data.configured.youtube && (
              <div className="sk-stats__item">
                <dt className="sk-subtle">{NAMES.youtube}</dt>
                <dd className="sk-text-sm">Not configured: set YOUTUBE_API_KEY</dd>
              </div>
            )}
            {!data.configured.jamendo && (
              <div className="sk-stats__item">
                <dt className="sk-subtle">{NAMES.jamendo}</dt>
                <dd className="sk-text-sm">Not configured: set JAMENDO_CLIENT_ID</dd>
              </div>
            )}
          </dl>
          <p className="sk-subtle">
            Checked {new Date(data.checkedAt).toLocaleString()}.{' '}
            <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => setAttempt((n) => n + 1)}>
              Check again
            </Button>
          </p>
        </>
      )}
    </Section>
  );
}
