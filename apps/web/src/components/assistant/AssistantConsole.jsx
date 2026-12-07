import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowUp, Loader2, Mic, MicOff, RotateCcw, Square } from 'lucide-react';
import { Artwork } from '../artwork/Artwork.jsx';
import { Button, IconButton } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Chip } from '../ui/Primitives.jsx';
import { useAssistant } from '../../features/assistant/useAssistant.js';
import { assistantActions } from '../../features/assistant/assistantSlice.js';
import { useSpeechRecognition } from '../../features/assistant/useSpeechRecognition.js';
import { settingsActions } from '../../features/settings/settingsSlice.js';
import { catalogue } from '../../services/engine.js';
import { artSeed } from '../../utils/media.js';

export const ASSISTANT_SUGGESTIONS = [
  'Play something beautiful',
  'Arijit Singh ke gaane bajao',
  'Play music from Rockstar',
  'Play 90s Bollywood hits',
  'Kishore Kumar romantic songs',
  'Kuch sad sunao',
  'Play Sunn Raha Hai',
  'Create a road trip playlist',
  'Next song',
  'Lower the volume',
];

function TrackPill({ id, onClick, disabled }) {
  const track = catalogue.getTrack(id);
  if (!track) return null;
  const content = (
    <>
      <Artwork seed={artSeed(track)} size="xs" rounded="sm" />
      <span className="sk-convo__pill-text">
        <span className="sk-truncate">{track.title}</span>
        <span className="sk-subtle sk-truncate">
          {catalogue.names(track.artistIds).slice(0, 2).join(', ')}
          {track.year ? ` · ${track.year}` : ''}
        </span>
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className="sk-convo__pill" onClick={onClick} disabled={disabled}>
      {content}
    </button>
  ) : (
    <div className="sk-convo__pill">{content}</div>
  );
}

function Message({ message, onChoose, onSuggest }) {
  const mine = message.role === 'user';
  return (
    <li className={`sk-convo__msg ${mine ? 'is-user' : 'is-sk'}`}>
      {!mine && <span className="sk-convo__who">SK</span>}
      <div className="sk-convo__bubble">
        <p>
          {message.via === 'voice' && (
            <>
              <Mic size={13} aria-hidden="true" className="sk-convo__via" />
              <span className="visually-hidden">Said: </span>
            </>
          )}
          {message.text}
        </p>
        {message.intent && (
          <span className="sk-convo__intent" title="Validated command the assistant executed">
            intent: {message.intent}
            {message.source === 'openai' ? ' · server AI' : ''}
          </span>
        )}
        {message.trackIds?.length > 0 && (
          <div className="sk-convo__pills">
            {message.trackIds.map((id) => (
              <TrackPill key={id} id={id} />
            ))}
          </div>
        )}
        {message.options?.length > 0 && (
          <div className="sk-convo__pills" role="group" aria-label="Choose a version">
            {message.options.map((id) => (
              <TrackPill key={id} id={id} disabled={message.resolved} onClick={() => onChoose(message.id, id)} />
            ))}
          </div>
        )}
        {message.suggestions?.length > 0 && (
          <div className="sk-chip-row">
            {message.suggestions.map((s) => (
              <Chip key={s} onClick={() => onSuggest(`Play ${s}`)}>
                {s}
              </Chip>
            ))}
          </div>
        )}
        {message.link && (
          <Link to={message.link.to} className="sk-convo__link">
            {message.link.label} →
          </Link>
        )}
      </div>
    </li>
  );
}

/** Live state of voice input and interpretation, announced to screen readers. */
function VoiceStatus({ voice, thinking, enabled, language }) {
  let content = null;
  if (thinking) {
    content = (
      <>
        <Loader2 size={14} className="sk-spin" aria-hidden="true" /> Understanding…
      </>
    );
  } else if (voice.status === 'listening') {
    content = (
      <>
        <span className="sk-voice-wave" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {voice.interim ? <span className="sk-voice-text">“{voice.interim}”</span> : `Listening in ${language === 'hi-IN' ? 'Hindi' : 'English'}…`}
      </>
    );
  } else if (voice.status === 'error') {
    content = (
      <>
        <MicOff size={14} aria-hidden="true" /> {voice.error}
      </>
    );
  } else if (enabled && !voice.supported) {
    content = 'Voice input is not supported in this browser. Type instead, or try Chrome, Edge or Safari.';
  }
  return (
    <p className={`sk-voice-status ${voice.status === 'error' ? 'is-error' : ''}`} role="status" aria-live="polite">
      {content}
    </p>
  );
}

/** Conversation UI for SK AI. Used in the assistant page and the quick-launch sheet. */
export function AssistantConsole({ compact = false, autoFocus = false }) {
  const dispatch = useDispatch();
  const messages = useSelector((s) => s.assistant.messages);
  const thinking = useSelector((s) => s.assistant.status === 'thinking');
  const { voiceLanguage, voiceConsent } = useSelector((s) => s.settings);
  const voiceEnabled = useSelector((s) => s.admin.flags.voiceInput);
  const { run, choose } = useAssistant();
  const [value, setValue] = useState('');
  const [consentOpen, setConsentOpen] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const onFinal = useCallback((text) => run(text, { via: 'voice' }), [run]);
  const voice = useSpeechRecognition({ lang: voiceLanguage, onFinal });
  const listening = voice.status === 'listening';

  const toggleMic = () => {
    if (listening) return voice.stop();
    if (!voiceConsent) return setConsentOpen(true);
    return voice.start();
  };

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = (text) => {
    run(text);
    setValue('');
    inputRef.current?.focus();
  };

  return (
    <div className={`sk-convo ${compact ? 'sk-convo--compact' : ''}`}>
      <ol className="sk-convo__list" ref={listRef} aria-live="polite" aria-label="Conversation with SK">
        {messages.map((m) => (
          <Message key={m.id} message={m} onChoose={choose} onSuggest={submit} />
        ))}
      </ol>
      <div className="sk-convo__suggest sk-chip-row sk-chip-row--scroll" aria-label="Try saying">
        {ASSISTANT_SUGGESTIONS.slice(0, compact ? 6 : 10).map((s) => (
          <Chip key={s} onClick={() => submit(s)}>
            {s}
          </Chip>
        ))}
      </div>
      <form
        className="sk-convo__form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
      >
        {voiceEnabled && voice.supported && (
          <IconButton
            icon={listening ? Square : Mic}
            label={listening ? 'Stop listening' : `Speak to SK (${voiceLanguage === 'hi-IN' ? 'Hindi' : 'English'})`}
            variant={listening ? 'accent' : 'soft'}
            className={listening ? 'sk-mic is-listening' : 'sk-mic'}
            aria-pressed={listening}
            onClick={toggleMic}
            disabled={thinking}
          />
        )}
        <label className="visually-hidden" htmlFor="sk-assistant-input">
          Tell SK what to play
        </label>
        <input
          id="sk-assistant-input"
          ref={inputRef}
          className="sk-convo__input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Say it the way you would say it — “SK, play something sad”"
          maxLength={300}
          autoComplete="off"
          autoFocus={autoFocus}
          data-autofocus={autoFocus ? true : undefined}
        />
        <IconButton icon={ArrowUp} label="Send" variant="accent" type="submit" disabled={!value.trim() || thinking} />
      </form>
      <VoiceStatus voice={voice} thinking={thinking} enabled={voiceEnabled} language={voiceLanguage} />
      <Modal
        open={consentOpen}
        onClose={() => setConsentOpen(false)}
        title="Use your voice with SK?"
        description="Voice input uses your browser’s built-in speech recognition."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConsentOpen(false)}>
              Not now
            </Button>
            <Button
              variant="primary"
              icon={Mic}
              onClick={() => {
                dispatch(settingsActions.updateSettings({ voiceConsent: true }));
                setConsentOpen(false);
                voice.start();
              }}
            >
              Allow and start
            </Button>
          </>
        }
      >
        <ul className="sk-consent-list">
          <li>Your browser asks for microphone permission. SK listens only after you tap the mic, and stops after one sentence.</li>
          <li>In Chrome and Edge, the audio is sent to the browser maker’s speech service to be turned into text. SK itself never receives or stores audio.</li>
          <li>Only the recognised text is used, exactly like typing it. You can change the language in Settings → Audio.</li>
        </ul>
      </Modal>
      {!compact && (
        <button type="button" className="sk-convo__reset" onClick={() => dispatch(assistantActions.clearConversation())}>
          <RotateCcw size={14} aria-hidden="true" /> Start a new conversation
        </button>
      )}
    </div>
  );
}
