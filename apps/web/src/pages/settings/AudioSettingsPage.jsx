import { useDispatch, useSelector } from 'react-redux';
import { Section } from '../../components/ui/Section.jsx';
import { Chip, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

const COUNTRIES = [
  { id: 'IN', label: 'India' },
  { id: 'PK', label: 'Pakistan' },
  { id: 'AE', label: 'UAE' },
  { id: 'GB', label: 'United Kingdom' },
  { id: 'US', label: 'United States' },
];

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
          label="Play songs from YouTube"
          description="Many songs play in YouTube’s player, which can show ads. Turn off to hear only free, ad-free songs."
          checked={s.allowYouTube}
          onChange={(v) => set({ allowYouTube: v })}
        />
        <Switch label="Play the next song automatically" description="When a song ends, the next one in your queue starts." checked={s.autoplay} onChange={(v) => set({ autoplay: v })} />
        <Switch
          label="Keep playing similar songs"
          description="When your queue ends, SK adds songs like the ones you’ve been enjoying."
          checked={s.smartContinue !== false}
          disabled={!s.autoplay}
          onChange={(v) => set({ smartContinue: v })}
        />
        <div className="sk-field">
          <label className="sk-field__label" htmlFor="set-volume">
            Volume: {muted ? 'muted' : `${percent}%`}
          </label>
          <input id="set-volume" className="sk-range" type="range" min="0" max="100" step="5" value={percent} style={{ '--sk-range-fill': `${percent}%` }} onChange={(e) => dispatch(playerActions.setVolume(Number(e.target.value) / 100))} />
        </div>
        <Switch
          label="Play a short preview if the full song can’t play"
          description="As a last resort, play a 30-second preview, clearly marked “Preview”."
          checked={s.allowPreviews !== false}
          onChange={(v) => set({ allowPreviews: v })}
        />
      </Section>

      <Section id="set-discovery" title="Discovery" description="New releases and charts come from this country.">
        <div className="sk-chip-row" role="group" aria-label="Discovery country">
          {COUNTRIES.map((c) => (
            <Chip key={c.id} selected={(s.discoveryCountry ?? 'IN') === c.id} onClick={() => set({ discoveryCountry: c.id })}>
              {c.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section id="set-voice" title="Voice assistant" description="The language you speak to SK.">
        <div className="sk-chip-row" role="group" aria-label="Voice language">
          {VOICE_LANGUAGES.map((l) => (
            <Chip key={l.id} selected={s.voiceLanguage === l.id} onClick={() => set({ voiceLanguage: l.id })}>
              {l.label}
            </Chip>
          ))}
        </div>
        <Switch label="Speak SK’s replies" description="SK answers out loud when you ask by voice." checked={s.speakReplies !== false} onChange={(v) => set({ speakReplies: v })} />
        <Switch
          label="Hands-free “Hey SK”"
          description={`Say “Hey SK” while the app is open. The microphone stays on until you leave the app or lock the phone.${s.voiceConsent ? '' : ' Turn it on first in SK AI.'}`}
          checked={Boolean(s.handsFree)}
          disabled={!s.voiceConsent && !s.handsFree}
          onChange={(v) => set({ handsFree: v })}
        />
      </Section>

    </>
  );
}
