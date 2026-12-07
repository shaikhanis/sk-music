import { useSelector } from 'react-redux';
import { AssistantOrb } from '../../components/assistant/AssistantOrb.jsx';
import { AssistantConsole } from '../../components/assistant/AssistantConsole.jsx';
import { DemoNotice } from '../../components/ui/Primitives.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

const CAPABILITIES = [
  ['Play', '“Play Kishore Kumar songs”, “Arijit ke sad songs chalao”'],
  ['Control', '“Pause”, “next song”, “volume kam karo”, “shuffle on”'],
  ['Collect', '“Like this song”, “Create a road trip playlist”'],
  ['Discover', '“Something peaceful”, “90s romantic Hindi”, “songs from DDLJ”'],
];

export default function AssistantPage() {
  useDocumentTitle('SK AI');
  const status = useSelector((s) => s.assistant.status);
  return (
    <div className="sk-page sk-assistant-page">
      <header className="sk-assistant-page__head">
        <AssistantOrb size={120} active={status === 'thinking'} />
        <div className="sk-assistant-page__intro">
          <p className="sk-eyebrow">SK AI music assistant</p>
          <h1 className="sk-page-head__title">Tell SK what you feel like hearing</h1>
          <p className="sk-muted">English, Hindi and Hinglish work. Every command is checked against a strict schema before anything happens.</p>
        </div>
      </header>
      <div className="sk-assistant-page__grid">
        <AssistantConsole autoFocus />
        <aside className="sk-card sk-assistant-page__help" aria-labelledby="sk-ai-help">
          <h2 id="sk-ai-help" className="sk-card__title">
            What SK understands
          </h2>
          <dl className="sk-help-list">
            {CAPABILITIES.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <DemoNotice compact>
            Requests are understood on this device by a rule-based parser. If the SK server has OpenAI configured, it interprets instead, and every answer is checked against the same fixed command list before anything runs. Tap the mic to speak in English or Hindi (change it in Settings → Audio); your browser’s speech service turns speech into text.
          </DemoNotice>
        </aside>
      </div>
    </div>
  );
}
