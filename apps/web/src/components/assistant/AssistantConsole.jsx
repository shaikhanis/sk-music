import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowUp, Mic, RotateCcw } from 'lucide-react';
import { Artwork } from '../artwork/Artwork.jsx';
import { IconButton } from '../ui/Button.jsx';
import { Chip } from '../ui/Primitives.jsx';
import { useAssistant } from '../../features/assistant/useAssistant.js';
import { assistantActions } from '../../features/assistant/assistantSlice.js';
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
        <p>{message.text}</p>
        {message.intent && !['voice-unavailable'].includes(message.intent) && (
          <span className="sk-convo__intent" title="Validated command the assistant executed">
            intent: {message.intent}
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

/** Conversation UI for SK AI. Used in the assistant page and the quick-launch sheet. */
export function AssistantConsole({ compact = false, autoFocus = false }) {
  const dispatch = useDispatch();
  const messages = useSelector((s) => s.assistant.messages);
  const { run, choose, explainVoice } = useAssistant();
  const [value, setValue] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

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
        <IconButton
          icon={Mic}
          label="Voice input (coming in Phase 5)"
          variant="soft"
          onClick={() => {
            explainVoice();
            inputRef.current?.focus();
          }}
        />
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
        <IconButton icon={ArrowUp} label="Send" variant="accent" type="submit" disabled={!value.trim()} />
      </form>
      {!compact && (
        <button type="button" className="sk-convo__reset" onClick={() => dispatch(assistantActions.clearConversation())}>
          <RotateCcw size={14} aria-hidden="true" /> Start a new conversation
        </button>
      )}
    </div>
  );
}
