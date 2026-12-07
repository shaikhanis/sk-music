import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Car, Moon, Play, Save, Sparkles, Sunrise, Zap } from 'lucide-react';
import { formatTotalDuration, LANGUAGES, MOODS } from '@sk/shared';
import { TrackList } from '../../components/media/TrackList.jsx';
import { MOOD_ICONS } from '../../components/media/CollectionTiles.jsx';
import { Section } from '../../components/ui/Section.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Chip, DemoNotice, EmptyState } from '../../components/ui/Primitives.jsx';
import { libraryActions } from '../../features/library/librarySlice.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { showToast } from '../../features/ui/uiSlice.js';
import { useTrackActions } from '../../hooks/useTrackActions.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { engine } from '../../services/engine.js';

const ERAS = [
  { id: 'any', label: 'Any era' },
  { id: 'classic', label: 'Classic (pre-1980)' },
  { id: 'nostalgia', label: 'Nostalgia (1980–2009)' },
  { id: 'modern', label: 'Modern (2010+)' },
];
const ENERGY_LABELS = ['', 'Very calm', 'Calm', 'Balanced', 'Upbeat', 'Full power'];
const DURATIONS = [15, 30, 60, 90];

const PRESETS = [
  { id: 'travel', label: 'I am travelling', icon: Car, values: { mood: 'travel', energy: 4, era: 'any', language: 'any', minutes: 60 } },
  { id: 'peaceful', label: 'Something peaceful', icon: Moon, values: { mood: 'peaceful', energy: 1, era: 'any', language: 'any', minutes: 30 } },
  { id: 'nostalgic', label: 'Take me back', icon: Sunrise, values: { mood: 'romantic', energy: 2, era: 'classic', language: 'hindi', minutes: 30 } },
  { id: 'energy', label: 'Need energy', icon: Zap, values: { mood: 'workout', energy: 5, era: 'modern', language: 'any', minutes: 30 } },
];

export default function MoodPage() {
  useDocumentTitle('Smart Mood Engine');
  const dispatch = useDispatch();
  const savedMood = useSelector((s) => s.settings.currentMood);
  const enabled = useSelector((s) => s.admin.flags.moodEngine);
  const { playList } = useTrackActions();
  const [opts, setOpts] = useState({ mood: MOODS.some((m) => m.id === savedMood) ? savedMood : 'romantic', language: 'any', energy: 3, era: 'any', minutes: 30 });
  const set = (patch) => setOpts((o) => ({ ...o, ...patch }));
  const mix = useMemo(() => engine.recommend.moodMix(opts), [opts]);
  const mood = MOODS.find((m) => m.id === opts.mood);
  const title = `${mood?.label ?? 'Mood'} mix`;
  const context = { type: 'mood-mix', id: `${opts.mood}-${opts.language}-${opts.era}-${opts.energy}`, label: title };

  if (!enabled) {
    return (
      <div className="sk-page">
        <EmptyState icon={Sparkles} title="The Mood Engine is switched off" action={<Button to="/admin/flags">Open feature flags</Button>}>
          An administrator turned this feature off in the demo admin panel.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="sk-page">
      <header className="sk-page-head">
        <p className="sk-eyebrow">Smart Mood Engine</p>
        <h1 className="sk-page-head__title">Build a mix for right now</h1>
        <p className="sk-muted">You choose the mood. SK never guesses how you feel from your data.</p>
      </header>

      <div className="sk-chip-row sk-chip-row--scroll" role="group" aria-label="Quick presets">
        {PRESETS.map((p) => (
          <Chip key={p.id} icon={p.icon} onClick={() => setOpts(p.values)}>
            {p.label}
          </Chip>
        ))}
      </div>

      <div className="sk-mood-builder">
        <fieldset className="sk-mood-builder__group sk-mood-builder__group--wide">
          <legend>Mood</legend>
          <div className="sk-mood-picker">
            {MOODS.map((m) => {
              const Icon = MOOD_ICONS[m.icon] ?? Sparkles;
              return (
                <button key={m.id} type="button" className={`sk-mood-pick ${opts.mood === m.id ? 'is-selected' : ''}`} style={{ '--sk-tile-hue': m.hue }} aria-pressed={opts.mood === m.id} onClick={() => set({ mood: m.id })}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="sk-mood-builder__group">
          <label className="sk-field__label" htmlFor="mood-lang">
            Language
          </label>
          <select id="mood-lang" className="sk-select" value={opts.language} onChange={(e) => set({ language: e.target.value })}>
            <option value="any">Any language</option>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sk-mood-builder__group">
          <label className="sk-field__label" htmlFor="mood-era">
            Era
          </label>
          <select id="mood-era" className="sk-select" value={opts.era} onChange={(e) => set({ era: e.target.value })}>
            {ERAS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sk-mood-builder__group">
          <label className="sk-field__label" htmlFor="mood-energy">
            Energy: <strong>{ENERGY_LABELS[opts.energy]}</strong>
          </label>
          <input id="mood-energy" className="sk-range" type="range" min={1} max={5} step={1} value={opts.energy} aria-valuetext={ENERGY_LABELS[opts.energy]} onChange={(e) => set({ energy: Number(e.target.value) })} />
        </div>

        <fieldset className="sk-mood-builder__group">
          <legend>Length</legend>
          <div className="sk-chip-row">
            {DURATIONS.map((d) => (
              <Chip key={d} selected={opts.minutes === d} onClick={() => set({ minutes: d })}>
                {d} min
              </Chip>
            ))}
          </div>
        </fieldset>
      </div>

      <Section
        id="mood-result"
        title={title}
        description={mix.trackIds.length ? `${mix.trackIds.length} songs · ${formatTotalDuration(mix.durationSec)} · ${mix.matched} matched your choices` : undefined}
      >
        {mix.trackIds.length ? (
          <>
            <div className="sk-hero__actions sk-mb-3">
              <Button variant="primary" icon={Play} onClick={() => playList(mix.trackIds, 0, context)}>
                Play mix
              </Button>
              <Button
                variant="ghost"
                icon={Save}
                onClick={() => {
                  dispatch(libraryActions.createPlaylist({ name: title, description: 'Made with the SK Smart Mood Engine', trackIds: mix.trackIds }));
                  dispatch(settingsActions.updateSettings({ currentMood: opts.mood }));
                  dispatch(showToast(`Saved “${title}” to your library`, 'success'));
                }}
              >
                Save as playlist
              </Button>
            </div>
            {mix.durationSec < opts.minutes * 60 && (
              <p className="sk-section-note">The demo catalogue has fewer matching songs than {opts.minutes} minutes. Try “Any language” or “Any era”.</p>
            )}
            <TrackList trackIds={mix.trackIds} context={context} label={title} />
          </>
        ) : (
          <EmptyState title="No songs match every choice" action={<Button onClick={() => set({ language: 'any', era: 'any' })}>Widen the search</Button>}>
            The demo catalogue is small. Loosen the language or era.
          </EmptyState>
        )}
      </Section>
      <DemoNotice compact>Mixes come from editorial mood tags on the demo catalogue, not from audio analysis.</DemoNotice>
    </div>
  );
}
