/**
 * Ranking YouTube search results for a FREE-TEXT request ("Kesariya chalao", "tum hi ho arijit").
 *
 * Catalogue songs are matched by the strict `selectSource` (same song, official channel only).
 * A free-text request has no catalogue entry to compare with, so these results are ranked instead:
 * official channels first, every word of the request should appear, and other versions (covers,
 * remixes, karaoke, lyric edits, slowed/8D edits, status clips, reactions) are pushed out unless
 * the listener asked for one. Results far from an ordinary song length are dropped.
 * Pure: no network. Playback of whatever is chosen stays in YouTube's official embedded player.
 */
import { isPlayable } from '@sk/api-contracts';
import { normalize } from '@sk/shared';
import { OFFICIAL_EXACT_CHANNELS, OFFICIAL_LABEL_CHANNELS } from './selectSource.js';

/** Words (and Hinglish verbs) that only ask for playback and say nothing about the song. */
const FILLER = [
  'hey sk', 'ok sk', 'okay sk', 'sk suno', 'please', 'pls', 'plz', 'zara', 'jara', 'kripya',
  'play kar do', 'play kardo', 'play karo', 'play kar', 'start karo', 'shuru karo', 'chala do', 'chalado', 'chalao', 'laga do', 'lagado', 'lagao',
  'baja do', 'bajado', 'bajao', 'bajaa', 'baja', 'suna do', 'sunado', 'sunao', 'play', 'karo', 'kar do', 'kardo', 'mujhe', 'sunna hai', 'sunna',
  'can you', 'could you', 'i want to hear', 'i want to listen to', 'listen to', 'the song', 'song', 'songs', 'gaana', 'gana', 'gaane', 'gane', 'geet', 'track', 'video',
  'बजाओ', 'चलाओ', 'सुनाओ', 'लगाओ', 'गाना', 'गीत',
];
const FILLER_RE = new RegExp(`(^|\\s)(${FILLER.map((w) => normalize(w)).sort((a, b) => b.length - a.length).join('|')})(?=\\s|$)`, 'gu');

/** Lower-case, trimmed, filler-free form of a request: the cache key for resolutions. */
export function normalizeSongQuery(query) {
  let q = ` ${normalize(String(query ?? '')).replace(/[!?.,"“”‘’]+/g, ' ')} `;
  // Run twice: removing one filler word can expose another ("play karo please").
  q = q.replace(FILLER_RE, ' ').replace(FILLER_RE, ' ');
  return q.replace(/\s+/g, ' ').trim().slice(0, 120);
}

/** Different renditions, penalised unless the request names them too. */
export const PENALISED = ['cover', 'remix', 'mix', 'dance mix', 'club mix', 'dj', 'reprise', 'unplugged', 'acoustic', 'live', 'recreated', 'version', 'karaoke', 'lyrics', 'lyrical', 'reaction', 'slowed', 'reverb', '8d', 'status', 'lofi', 'lo fi', 'sped up', 'mashup', 'instrumental', 'ringtone', 'shorts', 'whatsapp status', 'female version', 'male version', 'jukebox', 'nonstop', 'teaser', 'trailer', 'promo', 'making of', 'behind the scenes', 'dialogue', 'scene', 'full album', 'audio jukebox', 'nightcore', 'bass boosted', 'tutorial', 'piano cover', 'guitar cover'];
// Label channels publish their own "lyrical" videos of the original recording: a small penalty only.
const SOFT_ON_OFFICIAL = new Set(['lyrics', 'lyrical']);
const SONG_LENGTH = { min: 90, max: 12 * 60 };

const flat = (s) => normalize(String(s ?? '')).replace(/[()[\]|:"'’`.,!?\-–—_/#@&+]+/g, ' ').replace(/\s+/g, ' ').trim();
const has = (text, phrase) => ` ${text} `.includes(` ${phrase} `);
const squash = (s) => s.replace(/\s+/g, '');
const LABELS = OFFICIAL_LABEL_CHANNELS.map(flat);

/** 'topic' | 'vevo' | 'label' | 'artist' | null — how official the uploading channel is. */
export function channelKind(channel, queryText = '') {
  const raw = String(channel ?? '');
  const c = flat(raw);
  if (!c) return null;
  if (/\s-\s*topic$/i.test(raw)) return 'topic';
  if (squash(c).endsWith('vevo')) return 'vevo';
  if (OFFICIAL_EXACT_CHANNELS.includes(c) || LABELS.some((l) => c === l || c.startsWith(`${l} `))) return 'label';
  // The channel IS an artist named in the request ("arijit singh", "Arijit Singh Official").
  const bare = c.replace(/\b(official|music|channel)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (bare.length >= 3 && has(queryText, bare)) return 'artist';
  return null;
}

const KIND_SCORE = { topic: 40, vevo: 36, label: 32, artist: 28 };

/**
 * True when one part of the video title IS the request: "Kesariya (From Brahmastra)" or
 * "Coke Studio | Season 14 | Pasoori | Ali Sethi x Shae Gill" for "pasoori", but not
 * "Pasoori Nu (Full) SatyaPrem Ki Katha" (a different, later song).
 */
export function titlePartIs(title, request) {
  const want = flat(request);
  if (!want) return false;
  return String(title ?? '')
    .split(/[|()[\]\-–—:"“”]+| x | ft\.? | feat\.? /i)
    .map((part) => flat(part).replace(/\b(official|video|audio|song|full|lyrical|lyrics?|hd|4k)\b/g, ' ').replace(/\s+/g, ' ').trim())
    .some((part) => part === want);
}

/**
 * @param {string} query the listener's request (normalised here)
 * @param {object[]} tracks YouTube tracks (SK contract) from the Data API
 * @returns {{ranked: {track: object, score: number, official: boolean, why: string}[], best: object|null, alternates: object[]}}
 */
export function rankYouTubeResults(query, tracks = [], { limit = 3, expectedSec = 0 } = {}) {
  const q = flat(normalizeSongQuery(query));
  const words = [...new Set(q.split(' ').filter((w) => w.length > 1 || /\d/.test(w)))];
  const ranked = [];
  for (const track of tracks) {
    if (!track || track.provider !== 'youtube' || !isPlayable(track)) continue;
    if (track.duration > 0 && (track.duration < SONG_LENGTH.min || track.duration > SONG_LENGTH.max)) continue;
    // Duration sanity against the song's known length (catalogue and Apple lengths are close).
    if (expectedSec > 0 && track.duration > 0) {
      const lengthRatio = track.duration / expectedSec;
      if (lengthRatio < 0.5 || lengthRatio > 2.2) continue;
    }
    const channel = track.sourceMeta?.channelTitle ?? track.artist ?? '';
    const title = flat(track.title);
    const pool = `${title} ${flat(channel)}`;
    const matched = words.filter((w) => has(pool, w)).length;
    const ratio = words.length ? matched / words.length : 0;
    if (ratio < 0.5) continue;
    const kind = channelKind(channel, q);
    let score = ratio * 50 + (KIND_SCORE[kind] ?? 0);
    // A Topic channel of an artist the request does not name may be another song with this title.
    const topicArtist = kind === 'topic' ? flat(channel.replace(/\s-\s*topic$/i, '')) : '';
    if (kind === 'topic' && topicArtist && !has(q, topicArtist)) score -= 10;
    const views = track.sourceMeta?.viewCount;
    if (Number.isFinite(views) && views >= 0) score += Math.min(12, Math.log10(views + 1) * 1.5);
    const why = [kind ? `official ${kind === 'artist' ? 'artist' : kind} channel` : 'unverified channel'];
    for (const word of PENALISED) {
      if (!has(title, word) || has(q, word)) continue;
      score -= kind && SOFT_ON_OFFICIAL.has(word) ? 6 : 60;
      why.push(`marked “${word}”`);
    }
    // The request names the song: a title part that is exactly it beats a longer, different title.
    if (titlePartIs(track.title, q)) {
      score += 15;
      why.push('title is the song asked for');
    } else if (words.length <= 3) {
      score -= 8;
    }
    if (expectedSec > 0 && track.duration > 0) score += Math.max(0, 6 - Math.abs(track.duration - expectedSec) / 20);
    else if (track.duration >= 150 && track.duration <= 420) score += 4;
    if (track.sourceMeta?.licensedContent) score += 2;
    if (score < 40) continue;
    ranked.push({ track, score: Math.round(score), official: Boolean(kind), why: why.join('; ') });
  }
  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, limit + 1);
  return { ranked: top, best: top[0]?.track ?? null, alternates: top.slice(1).map((r) => r.track) };
}
