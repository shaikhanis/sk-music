import { validateCommand } from '@sk/api-contracts';
import { normalize } from '@sk/shared';

/**
 * Rule-based SK AI intent parser for English, Hindi (Devanagari) and Hinglish.
 * Phase 5 can swap this for an LLM, but the output must still pass `validateCommand`.
 */

const WAKE = /^(hey |hi |ok |okay |hello )?(sk|ess kay|एसके)\b\s*/u;
const POLITE = /\b(please|pls|plz|zara|jara|kripya)\b/gu;

// Word lists are normalised the same way as input so Devanagari nukta forms still match.
const has = (text, words) => words.some((w) => new RegExp(`(^|\\s)${normalize(w)}(\\s|$)`, 'u').test(text));

const PLAY_WORDS = ['play', 'bajao', 'baja', 'bajaa', 'bajado', 'chalao', 'chala do', 'chalado', 'sunao', 'suna do', 'sunado', 'lagao', 'laga do', 'put on', 'start', 'बजाओ', 'सुनाओ', 'चलाओ', 'लगाओ'];
const PAUSE_WORDS = ['pause', 'stop', 'ruko', 'roko', 'rok do', 'rokdo', 'ruk jao', 'band karo', 'band kar do', 'hold', 'रोको', 'रुको', 'बंद करो'];
const RESUME_WORDS = ['resume', 'continue', 'unpause', 'phir se chalao', 'chalu karo', 'chalu', 'wapas chalao', 'जारी रखो', 'फिर से चलाओ'];
const NEXT_WORDS = ['next', 'skip', 'agla', 'agle', 'aage', 'next song', 'अगला', 'आगे'];
const PREV_WORDS = ['previous', 'prev', 'go back', 'back', 'pichla', 'pichhla', 'peeche', 'last song', 'पिछला', 'पीछे'];
const DOWN_WORDS = ['lower', 'decrease', 'reduce', 'down', 'softer', 'quieter', 'kam', 'dheere', 'dhire', 'halka', 'कम', 'धीमे', 'धीरे'];
const UP_WORDS = ['raise', 'increase', 'up', 'louder', 'badhao', 'badha do', 'tez', 'zor se', 'unchi', 'ज़्यादा', 'बढ़ाओ', 'तेज़'];
const VOLUME_WORDS = ['volume', 'sound', 'awaaz', 'awaz', 'aawaz', 'आवाज़', 'आवाज'];

function stripWake(text) {
  return text.replace(WAKE, '').replace(POLITE, ' ').replace(/\s+/g, ' ').trim();
}

function playQuery(text) {
  let q = ` ${text} `;
  for (const w of [...PLAY_WORDS, 'i want to listen to', 'i want to hear', 'i want', 'can you', 'could you', 'mujhe', 'sunna hai', 'sunna', 'koi', 'kuch']) {
    q = q.replace(new RegExp(`\\s${normalize(w)}\\s`, 'gu'), ' ');
  }
  return q.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} input
 * @returns {{intent: string, params: object, utterance: string, language: 'hi'|'en'|'hinglish'}}
 */
export function parseCommand(input) {
  const utterance = String(input ?? '').trim().slice(0, 300);
  const text = stripWake(normalize(utterance));
  const language = /[ऀ-ॿ]/u.test(utterance)
    ? 'hi'
    : /\b(bajao|chalao|sunao|gaane|gaana|agla|pichla|awaaz|kam|karo|kuch|ke|wale)\b/u.test(text)
      ? 'hinglish'
      : 'en';

  const command = (intent, params = {}) => {
    const result = { intent, params, utterance, language };
    const { valid, errors } = validateCommand(result);
    return valid ? result : { intent: 'unknown', params: { reason: errors.join('; ') }, utterance, language };
  };

  if (!text) return command('help');
  if (/(what can you do|help|kya kar sakte|madad|मदद)/u.test(text)) return command('help');

  // Volume & mute
  if (/\bunmute\b/u.test(text)) return command('mute', { enabled: false });
  if (/\bmute\b/u.test(text) || has(text, ['chup', 'awaaz band', 'आवाज़ बंद'])) return command('mute', { enabled: true });
  const level = text.match(/(?:volume|awaaz|sound)\D{0,10}(\d{1,3})\s*(?:percent|%)?/u);
  if (level) return command('volume', { direction: 'set', level: Math.min(100, Number(level[1])) / 100 });
  if (has(text, VOLUME_WORDS) || /\b(louder|softer|quieter)\b/u.test(text)) {
    if (has(text, DOWN_WORDS)) return command('volume', { direction: 'down' });
    if (has(text, UP_WORDS)) return command('volume', { direction: 'up' });
  }

  // Transport
  if (has(text, ['shuffle', 'mix it up', 'shuffle karo'])) {
    return command('shuffle', { enabled: !/\b(off|band|stop|disable)\b/u.test(text) });
  }
  if (/\b(repeat|loop|dobara|dubara|फिर से)\b/u.test(text) && !has(text, PLAY_WORDS.filter((w) => w !== 'start'))) {
    if (/\b(off|stop|band|disable|no)\b/u.test(text)) return command('repeat', { mode: 'off' });
    if (/\b(all|playlist|queue|sab)\b/u.test(text)) return command('repeat', { mode: 'all' });
    return command('repeat', { mode: 'one' });
  }
  if (has(text, NEXT_WORDS) && text.split(' ').length <= 4) return command('next');
  if (has(text, PREV_WORDS) && text.split(' ').length <= 4) return command('previous');
  if (has(text, RESUME_WORDS) && text.split(' ').length <= 4) return command('resume');
  if (has(text, PAUSE_WORDS) && text.split(' ').length <= 4) return command('pause');

  // Library
  if (/(favourite|favorite|like this|love this|pasand|पसंद)/u.test(text) && !/^play\b/u.test(text)) return command('like');
  if (/\b(playlist)\b/u.test(text) && /\b(create|make|build|new|banao|bana do|banado|बनाओ)\b/u.test(text)) {
    const theme = text
      .replace(/\b(create|make|build|a|an|new|my|me|for|playlist|banao|bana|do|ek|please|of|with|songs|gaane)\b/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const name = theme ? `${theme.replace(/\b\w/g, (c) => c.toUpperCase())} by SK` : 'My SK Mix';
    return command('createPlaylist', { name: name.slice(0, 80), query: theme });
  }
  if (/(recently played|recent songs|recent tracks|my history|jo abhi suna|pichle gaane|haal hi)/u.test(text)) return command('playRecent');

  // Play requests: "play X", "X bajao", "kuch sad sunao", "something beautiful"
  if (has(text, PLAY_WORDS) || /\b(something|anything|i want to (listen|hear))\b/u.test(text)) {
    const query = playQuery(text);
    if (!query) return command('resume');
    return command('play', { query: query.slice(0, 200) });
  }

  // Bare transport words
  if (has(text, NEXT_WORDS)) return command('next');
  if (has(text, PREV_WORDS)) return command('previous');
  if (has(text, PAUSE_WORDS)) return command('pause');

  // Anything else is treated as a request to find music.
  return command('play', { query: text.slice(0, 200) });
}
