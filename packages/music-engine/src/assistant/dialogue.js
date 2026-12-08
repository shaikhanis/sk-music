import { MOODS, normalize } from '@sk/shared';

/**
 * Conversation context for SK. Remembers, for a short while:
 *  - the question SK asked (pending), so a short answer like "romantic" or "the latest ones"
 *    continues the request instead of starting a new search;
 *  - the list SK last showed, so "play the second one" plays exactly that song.
 * Pure (no network, no React). Answers become structured data the client executes; nothing here
 * can start audio or change the library by itself.
 */
const PENDING_TTL_MS = 90_000;
const word = (w) => new RegExp(`(^|\\s)${normalize(w)}(\\s|$)`, 'u');

/** "latest romantic songs" → { sort: 'recent', mood: 'romantic' }; null when it is not a refinement. */
export function parseRefinement(text) {
  const t = normalize(text);
  if (!t) return null;
  const sort = /(^|\s)(latest|new|newest|recent|naye|naya|nayi|nae)(\s|$)/u.test(t)
    ? 'recent'
    : /(^|\s)(popular|best|top|hits?|famous|mashhoor|superhit|greatest)(\s|$)/u.test(t)
      ? 'popular'
      : null;
  const mood = MOODS.find((m) => [m.id, m.label, ...m.aliases].some((a) => word(a).test(t)))?.id ?? null;
  const any = /(^|\s)(any|anything|kuch bhi|koi bhi|surprise me|just play|whatever|all|sab|mix)(\s|$)/u.test(t);
  if (!sort && !mood && !any) return null;
  return { sort: sort ?? 'popular', mood };
}

/** Picks an option by ordinal ("the second one", "doosra") or by name. */
export function pickOption(text, options, nameOf = (o) => o) {
  const t = normalize(text);
  const ordinals = [
    // "one" alone means the first, but not in "the second one".
    [0, /(^|\s)(first|1st|pehla|pahla|1|number one)(\s|$)|^(the )?one$/u],
    [1, /(^|\s)(second|2nd|two|doosra|dusra|2)(\s|$)/u],
    [2, /(^|\s)(third|3rd|three|teesra|tisra|3)(\s|$)/u],
    [3, /(^|\s)(fourth|4th|four|chautha|4)(\s|$)/u],
  ];
  // A name said in full wins, so "road trip 2" is the playlist of that name, not option 2.
  const exact = options.find((o) => normalize(nameOf(o)) === t);
  if (exact) return exact;
  for (const [i, re] of ordinals) if (re.test(t) && options[i]) return options[i];
  // Otherwise the longest name the answer contains ("Road Trip 2" before "Road Trip").
  const byName = options
    .filter((o) => {
      const n = normalize(nameOf(o));
      return n && (t.includes(n) || (t.length >= 3 && n.includes(t)));
    })
    .sort((a, b) => normalize(nameOf(b)).length - normalize(nameOf(a)).length)[0];
  return byName ?? null;
}

const TRANSPORT = new Set(['pause', 'resume', 'next', 'previous', 'stop', 'volume', 'mute', 'shuffle', 'repeat', 'like', 'nowPlaying', 'help', 'wake', 'seek', 'restart', 'clearQueue', 'navigate']);

export function createDialogue({ ttlMs = PENDING_TTL_MS, now = () => Date.now() } = {}) {
  let pending = null;
  let results = [];

  const live = () => (pending && now() - pending.at < ttlMs ? pending : null);

  return {
    getPending: live,
    /**
     * @param {null
     *   | {kind: 'artist-refine', artist: {id: string|null, name: string}}
     *   | {kind: 'playlist-theme'}
     *   | {kind: 'pick-playlist', options: {id: string, name: string}[]}
     *   | {kind: 'pick-playlist-add', options: {id: string, name: string}[], trackId: string}
     *   | {kind: 'mood-refine', options: {label: string, query?: string, shelf?: string, free?: string}[]}} p
     */
    setPending(p) {
      pending = p ? { ...p, at: now() } : null;
    },
    clearPending() {
      pending = null;
    },
    getResults: () => results,
    setResults(ids = []) {
      results = ids.filter(Boolean).slice(0, 50);
    },
    /** Track id for "play the Nth one" (index 49 means "the last one"). */
    resultAt(index) {
      if (!results.length) return null;
      return index >= 49 ? results[results.length - 1] : results[index] ?? null;
    },
    /**
     * Treats the listener's words as the answer to SK's open question, if there is one.
     * A complete new command (pause, next, "play Kishore Kumar") is NOT an answer: the question
     * is dropped and the command runs as usual. Returns null when the words are not an answer.
     */
    answer(text, command) {
      const p = live();
      if (!p) return null;
      if (command && TRANSPORT.has(command.intent)) {
        pending = null;
        return null;
      }
      if (p.kind === 'confirm') {
        // "Did you say Kesariya?" — yes plays it; no (or anything else) drops the question.
        pending = null;
        if (command?.intent === 'confirm') return { kind: 'confirm', yes: command.params.answer === 'yes', target: p.target };
        return null;
      }
      if (p.kind === 'artist-refine') {
        const refinement = parseRefinement(text);
        if (!refinement) {
          pending = null;
          return null;
        }
        pending = null;
        return { kind: 'artist-refine', artist: p.artist, ...refinement };
      }
      if (p.kind === 'playlist-theme') {
        pending = null;
        const theme = normalize(text)
          .replace(/(^|\s)(make it|call it|name it|for|a|an|the|my|playlist|songs?|gaane|with|of)(?=\s|$)/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return theme ? { kind: 'playlist-theme', theme } : null;
      }
      if (p.kind === 'pick-playlist') {
        const choice = pickOption(text, p.options, (o) => o.name);
        pending = null;
        return choice ? { kind: 'pick-playlist', playlist: choice } : null;
      }
      if (p.kind === 'pick-playlist-add') {
        const choice = pickOption(text, p.options, (o) => o.name);
        pending = null;
        return choice ? { kind: 'pick-playlist-add', playlist: choice, trackId: p.trackId } : null;
      }
      if (p.kind === 'mood-refine') {
        // "Peaceful", "the second one", "ghazals sunao", or a yes to the first offer.
        const t = normalize(text);
        const choice =
          pickOption(text, p.options, (o) => o.label) ??
          p.options.find((o) => normalize(o.label).split(' ').some((w) => w.length > 3 && t.includes(w))) ??
          (/^(yes|yeah|haan|han|ha|ok|okay|sure|theek hai|thik hai|chalo)$/u.test(t) ? p.options[0] : null);
        pending = null;
        return choice ? { kind: 'mood-refine', option: choice } : null;
      }
      pending = null;
      return null;
    },
  };
}
