import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Mic, MicOff, Volume2 } from 'lucide-react';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { stopSpeaking } from '../../services/voice/speech.js';
import { useHandsFreeState, useSpeaking } from '../../hooks/useVoiceState.js';

/**
 * What SK heard, and what it did, for a few seconds after a spoken command: the listener always
 * sees how SK understood them (speech recognisers mishear names).
 */
export function HeardChip({ showForMs = 8000 }) {
  const heard = useSelector((s) => [...s.assistant.messages].reverse().find((m) => m.role === 'user' && m.via === 'voice') ?? null);
  const answer = useSelector((s) => {
    const list = s.assistant.messages;
    const i = heard ? list.findIndex((m) => m.id === heard.id) : -1;
    return i >= 0 ? list.slice(i + 1).find((m) => m.role === 'sk') ?? null : null;
  });
  const [expiredId, setExpiredId] = useState(null);
  useEffect(() => {
    if (!heard?.id) return undefined;
    const t = setTimeout(() => setExpiredId(heard.id), Math.max(0, (heard.at ?? 0) + showForMs - Date.now()));
    return () => clearTimeout(t);
  }, [heard?.id, heard?.at, showForMs]);
  if (!heard || expiredId === heard.id) return null;
  return (
    <p className="sk-heard-chip" role="status" aria-live="polite" title={answer?.text ?? ''}>
      <span className="sk-heard-chip__label">SK heard</span> “{heard.text}”{answer ? <span className="sk-heard-chip__answer"> · {answer.text}</span> : null}
    </p>
  );
}

/** Visible whenever the microphone may be in use for hands-free, with a one-tap off switch. */
export function HandsFreeIndicator() {
  const dispatch = useDispatch();
  const { state } = useHandsFreeState();
  const speaking = useSpeaking();
  if (speaking) {
    return (
      <button type="button" className="sk-handsfree is-speaking" onClick={stopSpeaking} aria-label="SK is speaking. Stop speaking">
        <Volume2 size={15} aria-hidden="true" />
        <span className="sk-handsfree__text">Speaking</span>
      </button>
    );
  }
  if (!['listening', 'awake', 'paused'].includes(state)) return null;
  const label = state === 'awake' ? 'SK is listening…' : state === 'paused' ? 'Hands-free paused' : 'Say “Hey SK”';
  return (
    <button
      type="button"
      className={`sk-handsfree is-${state}`}
      onClick={() => dispatch(settingsActions.updateSettings({ handsFree: false }))}
      aria-label={`${label}. Hands-free is on: tap to turn it off`}
      title="Listening for “Hey SK”. Tap to turn off."
    >
      {state === 'paused' ? <MicOff size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />}
      <span className="sk-handsfree__dot" aria-hidden="true" />
      <span className="sk-handsfree__text">{label}</span>
    </button>
  );
}
