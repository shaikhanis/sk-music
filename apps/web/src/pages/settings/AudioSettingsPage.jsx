import { useDispatch, useSelector } from 'react-redux';
import { Section } from '../../components/ui/Section.jsx';
import { Chip, Switch } from '../../components/ui/Primitives.jsx';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { playerActions } from '../../features/player/playerSlice.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { ProviderStatus } from './settingsShared.jsx';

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
        <Switch
          label="Play 30-second previews when the full song is unavailable"
          description="If SK finds no authorised full-length source, it offers Apple’s 30-second preview of the same recording, labelled “Preview · 30 s”. Off: the song shows “Playback unavailable” instead."
          checked={s.allowPreviews !== false}
          onChange={(v) => set({ allowPreviews: v, ...(v ? {} : { preferBackgroundAudio: false, autoPreview: false }) })}
        />
        <Switch
          label="Play those previews without asking"
          disabled={s.allowPreviews === false}
          description="Off: when the full song can’t be found, SK asks “Full song playback unavailable. Play 30-second preview?” and waits. On: the preview plays straight away, still labelled “Preview · 30 s”."
          checked={Boolean(s.autoPreview)}
          onChange={(v) => set({ autoPreview: v })}
        />
        <Switch
          label="Prefer audio that keeps playing with the screen off"
          disabled={s.allowPreviews === false}
          description="Phones pause the YouTube player when the screen turns off. With this on, SK plays Apple’s 30-second preview (a direct audio file that keeps playing) when it is available, instead of the full song on YouTube. Previews are always labelled."
          checked={Boolean(s.preferBackgroundAudio)}
          onChange={(v) => set({ preferBackgroundAudio: v })}
        />
        <p className="sk-subtle">SK plays only authorised recordings: an official YouTube upload, licensed audio, or Apple’s labelled 30-second preview. If none is found, the song shows “Playback unavailable”. Another recording is never substituted.</p>
      </Section>

      <Section id="set-discovery" title="Discovery" description="Which country’s Apple catalogue SK searches for songs, albums and new releases outside the SK catalogue. Release lists differ by country.">
        <div className="sk-chip-row" role="group" aria-label="Discovery country">
          {COUNTRIES.map((c) => (
            <Chip key={c.id} selected={(s.discoveryCountry ?? 'IN') === c.id} onClick={() => set({ discoveryCountry: c.id })}>
              {c.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section id="set-voice" title="Voice assistant" description="The language you speak to Ask SK. Recognition runs in your browser’s speech service.">
        <div className="sk-chip-row" role="group" aria-label="Voice language">
          {VOICE_LANGUAGES.map((l) => (
            <Chip key={l.id} selected={s.voiceLanguage === l.id} onClick={() => set({ voiceLanguage: l.id })}>
              {l.label}
            </Chip>
          ))}
        </div>
        <Switch label="Speak SK’s replies" description="When you ask by voice, SK reads its answer aloud using your device’s speech voice." checked={s.speakReplies !== false} onChange={(v) => set({ speakReplies: v })} />
        <Switch
          label="Hands-free “Hey SK”"
          description={`Listens for “Hey SK” while this tab is open and visible. The microphone stays on in that time and your browser’s speech service hears what is said. It stops when you leave the tab or lock the phone.${s.voiceConsent ? '' : ' Switch it on first in SK AI, where you agree to microphone use.'}`}
          checked={Boolean(s.handsFree)}
          disabled={!s.voiceConsent && !s.handsFree}
          onChange={(v) => set({ handsFree: v })}
        />
      </Section>

      <Section id="set-providers" title="Streaming providers" description="Configured on the server by the administrator. Keys are never sent to your browser.">
        <ProviderStatus />
      </Section>
    </>
  );
}
