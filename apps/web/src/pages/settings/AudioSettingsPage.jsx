import { useDispatch, useSelector } from 'react-redux';
import { Section } from '../../components/ui/Section.jsx';
import { Chip, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { ProviderStatus } from './settingsShared.jsx';

const VOICE_LANGUAGES = [
  { id: 'en-IN', label: 'English (India)' },
  { id: 'hi-IN', label: 'हिन्दी (Hindi)' },
];

export default function AudioSettingsPage() {
  useDocumentTitle('Audio settings');
  const dispatch = useDispatch();
  const s = useSelector((st) => st.settings);
  const { volume, muted } = useSelector((st) => st.player);
  const set = (patch) => dispatch(settingsActions.updateSettings(patch));
  const percent = Math.round(volume * 100);

  return (
    <>
      <Section id="set-playback" title="Playback">
        <Switch
          label="Use the official YouTube player"
          description="Songs whose authorised recording is on YouTube play in YouTube's own embedded player, with its branding and ads. Turn off to use licensed audio files only."
          checked={s.allowYouTube}
          onChange={(v) => set({ allowYouTube: v })}
        />
        <Switch label="Play the next song automatically" description="When a song ends, continue with the next one in the queue. Off stops after each song." checked={s.autoplay} onChange={(v) => set({ autoplay: v })} />
        <Switch
          label="Keep playing similar songs"
          description="When the queue ends, SK adds songs like the ones you just played, leaning towards artists you liked and away from songs you skipped. Worked out on this device; nothing is sent anywhere."
          checked={s.smartContinue !== false}
          disabled={!s.autoplay}
          onChange={(v) => set({ smartContinue: v })}
        />
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="set-volume">
            Volume: {muted ? 'muted' : `${percent}%`}
          </label>
          <input id="set-volume" className="sk-range" type="range" min="0" max="100" step="5" value={percent} style={{ '--sk-range-fill': `${percent}%` }} onChange={(e) => dispatch(playerActions.setVolume(Number(e.target.value) / 100))} />
          <p className="sk-subtle">The YouTube player follows this volume too.</p>
        </div>
        <p className="sk-subtle">SK plays only authorised recordings. If none is found, the song shows “Playback unavailable” — another recording is never substituted.</p>
      </Section>

      <Section id="set-voice" title="Voice assistant" description="The language you speak to Ask SK. Recognition runs in your browser’s speech service.">
        <div className="sk-chip-row" role="group" aria-label="Voice language">
          {VOICE_LANGUAGES.map((l) => (
            <Chip key={l.id} selected={s.voiceLanguage === l.id} onClick={() => set({ voiceLanguage: l.id })}>
              {l.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section id="set-providers" title="Streaming providers" description="Configured on the server by the administrator. Keys are never sent to your browser.">
        <ProviderStatus />
      </Section>
    </>
  );
}
