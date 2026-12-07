import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { History, Play, Trash2 } from 'lucide-react';
import { TrackList } from '../../components/media/TrackList.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { DemoNotice, EmptyState } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function HistoryPage() {
  useDocumentTitle('Listening History');
  const dispatch = useDispatch();
  const history = useSelector((s) => s.library.history);
  const remember = useSelector((s) => s.settings.rememberHistory);
  const { playList } = useTrackActions();
  const [confirm, setConfirm] = useState(false);

  const groups = useMemo(() => {
    const map = new Map();
    for (const entry of history) {
      const label = dayLabel(entry.at);
      if (!map.has(label)) map.set(label, []);
      const list = map.get(label);
      if (!list.includes(entry.trackId)) list.push(entry.trackId);
    }
    return [...map.entries()];
  }, [history]);

  return (
    <div className="sk-page">
      <header className="sk-page-head sk-page-head--row">
        <div>
          <p className="sk-eyebrow">Your library</p>
          <h1 className="sk-page-head__title">Listening history</h1>
        </div>
        {history.length > 0 && (
          <div className="sk-page-head__actions">
            <Button variant="primary" icon={Play} onClick={() => playList([...new Set(history.map((h) => h.trackId))], 0, { type: 'history', id: 'history', label: 'History' })}>
              Play all
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
              Clear history
            </Button>
          </div>
        )}
      </header>

      <DemoNotice compact>
        {remember
          ? 'History is stored only in this browser and is used for “Continue listening” and your mixes. You can turn it off in Settings.'
          : 'History recording is off. New plays are not saved. Turn it back on in Settings.'}
      </DemoNotice>

      {groups.length ? (
        groups.map(([label, ids]) => (
          <section key={label} className="sk-history-day" aria-labelledby={`hist-${label}`}>
            <h2 id={`hist-${label}`} className="sk-history-day__title">
              {label}
            </h2>
            <TrackList trackIds={ids} context={{ type: 'history', id: label, label: `History · ${label}` }} label={`Played ${label}`} />
          </section>
        ))
      ) : (
        <EmptyState icon={History} title="No listening history" action={<Button to="/">Back to Home</Button>}>
          {remember ? 'Songs you play will be listed here.' : 'History recording is turned off in Settings.'}
        </EmptyState>
      )}

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Clear listening history?"
        description="This removes every play stored on this device. Mixes will recalculate from your likes and follows."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                dispatch(libraryActions.clearHistory());
                dispatch(showToast('Listening history cleared', 'success'));
                setConfirm(false);
              }}
            >
              Clear history
            </Button>
          </>
        }
      >
        <p className="sk-muted">This cannot be undone.</p>
      </Modal>
    </div>
  );
}
