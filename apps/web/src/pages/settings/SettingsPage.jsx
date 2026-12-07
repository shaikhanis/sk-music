import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Monitor, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Chip, DemoNotice, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { libraryActions } from '../../features/library/librarySlice.js';
import { familyActions } from '../../features/family/familySlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { isToneSupported } from '../../services/playback/playbackService.js';
import { catalogue } from '../../services/engine.js';

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['Shift + →', 'Next song'],
  ['Shift + ←', 'Previous song / restart'],
  ['M', 'Mute or unmute'],
  ['/', 'Focus search'],
  ['Esc', 'Close dialogs and the full-screen player'],
];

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
          label="Demo tone"
          description={
            isToneSupported()
              ? 'Plays a short generated chord pattern so you can hear the player working. No real recordings are played in Phase 1.'
              : 'Your browser does not support Web Audio, so playback is silent and only the timer runs.'
          }
          checked={s.demoTone}
          disabled={!isToneSupported()}
          onChange={(v) => set({ demoTone: v })}
        />
      </Section>

      <Section id="set-privacy" title="Privacy" description="Everything below is stored only in this browser. Nothing is sent to a server in Phase 1.">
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
          This is a frontend prototype. The catalogue holds {stats.tracks} songs from {stats.movies} films and {stats.artists} artists as metadata only: no recordings are licensed or streamed, artwork is generated, and credits that could not be verified are left blank instead of guessed. Real playback needs licensed providers (Phase 3).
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
