import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, CircleSlash, Monitor, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, DemoNotice, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { familyActions } from '../../features/family/familySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { streamsApi } from '../../services/streams/streamsApi.js';
import { catalogue } from '../../services/engine.js';

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['Shift + →', 'Next song'],
  ['Shift + ←', 'Previous song / restart'],
  ['M', 'Mute or unmute'],
  ['/', 'Focus search'],
  ['Esc', 'Close dialogs and the full-screen player'],
];

function ProviderRow({ name, ready, detail }) {
  const Icon = ready ? CheckCircle2 : CircleSlash;
  return (
    <li className={`sk-provider-row ${ready ? 'is-ready' : ''}`}>
      <Icon size={16} aria-hidden="true" />
      <span>
        <strong>{name}</strong> — {detail}
      </span>
    </li>
  );
}

/** Which streaming providers this deployment has credentials for (checked server-side). */
function ProviderStatus() {
  const [providers, setProviders] = useState(null);
  useEffect(() => {
    let live = true;
    streamsApi.providers().then((p) => live && setProviders(p));
    return () => {
      live = false;
    };
  }, []);
  if (!providers) return <p className="sk-subtle" role="status">Checking streaming providers…</p>;
  const offline = providers.error === 'network_error' || providers.error === 'not_configured';
  return (
    <div className="sk-provider-status">
      {offline && <p className="sk-subtle">The streaming API is not reachable from this build, so songs cannot be looked up.</p>}
      <ul className="sk-provider-list">
        <ProviderRow name="YouTube search" ready={providers.youtube?.search} detail={providers.youtube?.search ? 'finds official uploads for catalogue songs' : 'not configured (needs a YouTube Data API key on the server)'} />
        <ProviderRow name="YouTube links" ready={providers.youtube?.links} detail={providers.youtube?.links ? 'paste a youtube.com link in Search to play it' : 'unavailable'} />
        <ProviderRow name="Jamendo licensed audio" ready={providers.jamendo?.search} detail={providers.jamendo?.search ? 'Creative Commons tracks, non-commercial use' : 'not configured (needs a Jamendo client ID on the server)'} />
      </ul>
    </div>
  );
}

export default function SettingsPage() {
  useDocumentTitle('Settings');
  const dispatch = useDispatch();
  const s = useSelector((st) => st.settings);
  const historyCount = useSelector((st) => st.library.history.length);
  const [confirmReset, setConfirmReset] = useState(false);
  const set = (patch) => dispatch(settingsActions.updateSettings(patch));
  const stats = catalogue.stats();

  return (
    <div className="sk-page sk-page--narrow">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Settings</p>
        <h1 className="sk-page-head__title">Make SK yours</h1>
      </header>

      <Section id="set-appearance" title="Appearance">
        <div className="sk-chip-row" role="group" aria-label="Theme">
          <Chip icon={Moon} selected={s.theme === 'dark'} onClick={() => set({ theme: 'dark' })}>
            Dark
          </Chip>
          <Chip icon={Sun} selected={s.theme === 'light'} onClick={() => set({ theme: 'light' })}>
            Light
          </Chip>
          <Chip icon={Monitor} selected={s.theme === 'system'} onClick={() => set({ theme: 'system' })}>
            Match device
          </Chip>
        </div>
        <Switch
          label="Reduce motion"
          description="Turns off animated backgrounds, the orb pulse and card transitions. “Off” follows your device setting."
          checked={s.motion === 'reduce'}
          onChange={(v) => set({ motion: v ? 'reduce' : 'system' })}
        />
      </Section>

      <Section id="set-playback" title="Playback">
        <Switch
          label="Use the official YouTube player"
          description="Songs whose authorised recording is on YouTube play in YouTube's own embedded player, with its branding and ads. Turn off to use licensed audio files only."
          checked={s.allowYouTube}
          onChange={(v) => set({ allowYouTube: v })}
        />
        <p className="sk-subtle">SK plays only authorised recordings. If none is found, the song shows “Playback unavailable” — another recording is never substituted.</p>
        <ProviderStatus />
      </Section>

      <Section id="set-privacy" title="Privacy" description="Everything below is stored only in this browser. To find a recording, only the song title and artist are sent to SK's streaming API.">
        <Switch label="Remember listening history" description={`Used for Continue Listening and mixes. ${historyCount} plays stored.`} checked={s.rememberHistory} onChange={(v) => set({ rememberHistory: v })} />
        <Switch label="Personalised recommendations" description="Use your likes, follows and history for Made For You. Off gives everyone the same editorial picks." checked={s.personalised} onChange={(v) => set({ personalised: v })} />
        <div className="sk-settings-actions">
          <Button
            variant="secondary"
            icon={Trash2}
            disabled={!historyCount}
            onClick={() => {
              dispatch(libraryActions.clearHistory());
              dispatch(showToast('Listening history cleared', 'success'));
            }}
          >
            Clear history
          </Button>
          <Button variant="danger" icon={RotateCcw} onClick={() => setConfirmReset(true)}>
            Reset demo data
          </Button>
        </div>
        <p className="sk-subtle">Deleting an account and exporting your data become available with accounts in Phase 2, in line with India’s DPDP Act.</p>
      </Section>

      <Section id="set-keys" title="Keyboard shortcuts">
        <dl className="sk-shortcuts">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="sk-shortcuts__row">
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="set-about" title="About this demo">
        <DemoNotice title="SK Music Universe — Phase 1">
          The catalogue holds {stats.tracks} songs from {stats.movies} films and {stats.artists} artists as metadata only: SK holds no recording rights, artwork is generated, and credits that could not be verified are left blank instead of guessed. Recordings play only from authorised providers: official uploads in the YouTube embedded player, or Creative Commons audio from Jamendo.
        </DemoNotice>
      </Section>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all demo data?"
        description="Your likes, playlists, history, family room and settings go back to the starting demo state."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={RotateCcw}
              onClick={() => {
                dispatch(libraryActions.resetLibrary());
                dispatch(familyActions.resetFamily());
                dispatch(settingsActions.resetSettings());
                dispatch(showToast('Demo data reset', 'success'));
                setConfirmReset(false);
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        <p className="sk-muted">This cannot be undone.</p>
      </Modal>
    </div>
  );
}
