import { useDispatch, useSelector } from 'react-redux';
import { Monitor, Moon, Sun } from 'lucide-react';
import { Section } from '../../components/ui/Section.jsx';
import { Chip, DemoNotice, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { InstallCard } from '../../components/layout/Pwa.jsx';

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['Shift + →', 'Next song'],
  ['Shift + ←', 'Previous song / restart'],
  ['M', 'Mute or unmute'],
  ['/', 'Focus search'],
  ['K', 'Talk to SK (opens the assistant, ready to type)'],
  ['Esc', 'Close dialogs and the full-screen player'],
];

export default function SettingsPage() {
  useDocumentTitle('Settings');
  const dispatch = useDispatch();
  const s = useSelector((st) => st.settings);
  const set = (patch) => dispatch(settingsActions.updateSettings(patch));

  return (
    <>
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

      <Section id="set-install" title="Install the app">
        <InstallCard />
        <p className="sk-subtle">Installed or not, SK needs a connection to play music. Offline, it opens with your library and settings.</p>
      </Section>

      <Section id="set-about" title="About SK">
        <DemoNotice title="Where the music comes from">
          SK doesn’t own any recordings. Songs play only from places allowed to share them: official uploads in YouTube’s own player, free music that artists share under Creative Commons, and short previews (always labelled). Cover art and artist photos are credited.
        </DemoNotice>
      </Section>
    </>
  );
}
