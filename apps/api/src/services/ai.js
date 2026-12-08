import { COMMAND_INTENTS, validateCommand } from '@sk/api-contracts';
import { engine } from './catalogue.js';

/**
 * Provider-independent command interpretation.
 * - With OPENAI_API_KEY: the model must return ONE command as JSON matching a strict schema.
 * - Always: the result must pass validateCommand. Anything else falls back to the rule-based
 *   parser. Commands are data; the client maps each intent to a fixed, pre-written action.
 */
const SYSTEM = `You convert a music listener's request (English, Hindi in Devanagari, or Hinglish) into exactly one command for the SK Music Universe player.
Allowed intents and params:
${Object.entries(COMMAND_INTENTS)
  .map(([k, v]) => `- ${k}: ${v.params.join(', ') || '(none)'}`)
  .join('\n')}
Rules: "query" is the song/artist/film/mood text to search, in the listener's words (max 200 chars). "name" is a playlist name. "mood" is one of: romantic, sad, happy, heartbreak, motivation, travel, party, workout, relax, focus, rainy-day, late-night, devotional, peaceful. "filters" may only use mood, language, genre, decade (e.g. "1990s"). repeat.mode is off|all|one. volume.direction is up|down|set, level 0..1. Never invent song ids. If the request is not about music playback or search, use "unknown" with a short reason.`;

const SCHEMA = {
  name: 'sk_command',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['intent', 'params'],
    properties: {
      intent: { type: 'string', enum: Object.keys(COMMAND_INTENTS).filter((k) => !['createPlaylist', 'playRecent'].includes(k)) },
      params: {
        type: 'object',
        additionalProperties: false,
        required: ['query', 'name', 'mood', 'mode', 'direction', 'level', 'enabled', 'reason', 'filters'],
        properties: {
          query: { type: ['string', 'null'] },
          name: { type: ['string', 'null'] },
          mood: { type: ['string', 'null'] },
          mode: { type: ['string', 'null'], enum: ['off', 'all', 'one', null] },
          direction: { type: ['string', 'null'], enum: ['up', 'down', 'set', null] },
          level: { type: ['number', 'null'] },
          enabled: { type: ['boolean', 'null'] },
          reason: { type: ['string', 'null'] },
          filters: {
            type: ['object', 'null'],
            additionalProperties: false,
            required: ['mood', 'language', 'genre', 'decade'],
            properties: { mood: { type: ['string', 'null'] }, language: { type: ['string', 'null'] }, genre: { type: ['string', 'null'] }, decade: { type: ['string', 'null'] } },
          },
        },
      },
    },
  },
};

/** Removes nulls and params the intent does not accept, so validateCommand can judge the rest. */
function tidy(raw) {
  const spec = COMMAND_INTENTS[raw?.intent];
  if (!spec) return raw;
  const params = {};
  for (const [k, v] of Object.entries(raw.params ?? {})) {
    if (v === null || !spec.params.includes(k)) continue;
    if (k === 'filters') {
      const f = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null));
      if (Object.keys(f).length) params.filters = f;
    } else params[k] = v;
  }
  return { intent: raw.intent, params };
}

export function createAiService(config, { fetchImpl = globalThis.fetch } = {}) {
  async function viaOpenAI(text) {
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.openai.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: config.openai.model, temperature: 0, max_tokens: 200, response_format: { type: 'json_schema', json_schema: SCHEMA }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`openai_${res.status}`);
    const body = await res.json();
    return tidy(JSON.parse(body.choices?.[0]?.message?.content ?? '{}'));
  }

  return {
    provider: config.openai ? 'openai' : 'rules',
    async interpret(text) {
      const rules = engine.parseCommand(text);
      if (config.openai) {
        try {
          const command = await viaOpenAI(text);
          if (validateCommand(command).valid && command.intent !== 'unknown') return { ...command, utterance: text, language: rules.language, source: 'openai' };
        } catch {
          // fall through to the rule-based parser
        }
      }
      return { ...rules, source: 'rules' };
    },
  };
}
