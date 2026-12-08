import { editDistance, normalize } from '@sk/shared';

/**
 * Fuzzy matching of what a speech recogniser heard against names SK knows (songs, singers,
 * films, actors). Recognisers often mishear Indian names: "kesaria" for "Kesariya", "arjit singh"
 * for "Arijit Singh", "channa mereya" for "Channa Mereya". On-device, no network.
 *
 * A match carries a confidence from 0 to 1. The assistant plays a confident match, asks
 * "Did you say …?" for a likely one, and ignores the rest.
 */
const NOISE = /(^|\s)(songs?|gaane|gane|gaana|gana|geet|hits?|ke|ki|ka|wale|waale|music|the|movie|film|by|from|of)(?=\s|$)/gu;
const clean = (s) => normalize(s).replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
const squash = (s) => s.replace(/\s+/g, '');

/** 0–1 similarity of two names: whole-string edit distance, or word-by-word for multi-word names. */
export function similarity(a, b) {
  const x = clean(a);
  const y = clean(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const len = Math.max(squash(x).length, squash(y).length);
  const whole = 1 - Math.min(len, editDistance(squash(x), squash(y), len)) / len;
  const xs = x.split(' ');
  const ys = y.split(' ');
  if (xs.length < 2 && ys.length < 2) return Math.max(0, whole);
  // Every word of the known name should be heard (spelling slips allowed).
  const near = (w, pool) => pool.some((p) => p === w || (w.length >= 3 && p.length >= 3 && editDistance(p, w) <= (w.length >= 6 ? 2 : 1)));
  const covered = ys.filter((w) => near(w, xs)).length / ys.length;
  const extra = xs.filter((w) => !near(w, ys)).length / xs.length;
  return Math.max(0, whole, covered - extra * 0.5);
}

/**
 * @param {{kind: string, id: string, name: string}[]} entries
 * @returns {(query: string, options?: {kinds?: string[], min?: number}) => {kind: string, id: string, name: string, confidence: number}[]}
 */
export function createFuzzyIndex(entries) {
  const list = entries.filter((e) => e?.name).map((e) => ({ ...e, key: clean(e.name) })).filter((e) => e.key.length >= 2);
  return (query, { kinds = null, min = 0.6, limit = 3 } = {}) => {
    const q = clean(query);
    if (q.length < 2) return [];
    return list
      .filter((e) => !kinds || kinds.includes(e.kind))
      .map((e) => ({ kind: e.kind, id: e.id, name: e.name, confidence: Math.round(similarity(q, e.key) * 100) / 100 }))
      .filter((m) => m.confidence >= min)
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, limit);
  };
}

/** How the assistant treats a fuzzy match. */
export const FUZZY = { play: 0.9, ask: 0.7 };
