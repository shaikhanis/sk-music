/**
 * Smart playback selection.
 *
 * Given a catalogue song and candidate provider tracks, pick an AUTHORISED version of THAT
 * song — preferably the original recording — or report that none exists. It never returns
 * a different song, a cover, karaoke, a remix or a compilation as a substitute.
 */
import { isPlayable } from '@sk/api-contracts';
import { editDistance, normalize } from '@sk/shared';

/** Channels of record labels that publish original recordings. Editorial list; extend with care. */
export const OFFICIAL_LABEL_CHANNELS = [
  't-series', 'tseries', 'sony music india', 'sony music south', 'saregama music', 'saregama', 'saregama tamil', 'saregama telugu',
  'zee music company', 'yrf', 'yash raj films', 'tips official', 'tips music', 'eros now music', 'shemaroo filmi gaane',
  'speed records', 'times music', 'aditya music', 'lahari music', 'think music india', 'venus', 'universal music india',
  'white hill music', 'desi melodies', 'dharma productions', 'excel entertainment', 'zee music marathi', 'everest marathi',
  'sony music entertainment', 'warner music india', 'atlantic records', 'republic records', 'columbia records',
  'interscope records', 'island records', 'capitol records', 'rca records', 'def jam recordings', 'hybe labels',
  // Punjabi labels
  'geet mp3', 'saga music', 'jass records', 'humble music', 'tips punjabi',
];

/**
 * Official channels accepted by their EXACT name only (no "starts with"), because fan channels
 * often borrow these names ("Coke Studio Hits"). Coke Studio produces and owns its recordings.
 */
export const OFFICIAL_EXACT_CHANNELS = ['coke studio pakistan', 'coke studio bharat', 'coke studio'];

const isLabelChannel = (channelClean) =>
  OFFICIAL_EXACT_CHANNELS.includes(channelClean) || OFFICIAL_LABEL_CHANNELS.map(clean).some((l) => channelClean === l || channelClean.startsWith(`${l} `));

/** Words that mark a different rendition. Allowed only when the catalogue title has them too. */
const OTHER_VERSION = ['cover', 'karaoke', 'instrumental', 'remix', 'lofi', 'lo fi', 'slowed', 'reverb', '8d', 'reprise', 'unplugged', 'mashup', 'ringtone', 'status', 'flute', 'piano version', 'guitar', 'live', 'jukebox', 'nonstop', 'non stop', 'medley', 'sped up', 'female version', 'male version', 'tutorial', 'reaction', 'shorts', 'club mix', 'dj mix', 'sad version', 'trending version', '1 min', 'taylor s version', 'taylors version', 'bpm', 're recorded', 'rerecorded', 'dubbed'];

/** A language named in brackets ("(Malayalam)") marks a dubbed version unless it is the song's own language. */
const LANGUAGES = ['hindi', 'tamil', 'telugu', 'malayalam', 'kannada', 'marathi', 'bengali', 'punjabi', 'gujarati', 'english'];

/** Decorations that labels add to video titles and that say nothing about the song. */
const NOISE = /\b(official|music|lyric(al)?|lyrics|video|audio|song|full|hd|4k|hq|with|from|movie|film|feat|ft|the|a)\b/g;

const flat = (s) => normalize(String(s ?? '')).replace(/[()[\]|:"'’`.,!?\-–—_/]+/g, ' ').replace(/\s+/g, ' ').trim();
const clean = (s) => flat(String(s ?? '').replace(/\(.*?\)|\[.*?\]/g, ' '));
const tokens = (s) => clean(s).replace(NOISE, ' ').split(' ').filter(Boolean);

// Hinglish transliterations often differ by a trailing h or n ("to/toh", "hai/hain").
const stem = (t) => t.replace(/[hn]$/, '');
function tokenMatches(token, pool) {
  return pool.some((p) => p === token || (token.length >= 2 && stem(p) === stem(token)) || (token.length >= 4 && p.length >= 4 && editDistance(p, token) <= 1));
}

/** Every word of the catalogue title must appear in the candidate title (1-letter tolerance for spelling variants like "to/toh"). */
export function titleMatches(songTitle, candidateTitle) {
  const want = tokens(songTitle);
  if (!want.length) return false;
  const pool = tokens(candidateTitle);
  return want.every((t) => tokenMatches(t, pool));
}

const containsPhrase = (haystack, phrase, cleaner = clean) => {
  const h = ` ${cleaner(haystack)} `;
  const p = cleaner(phrase);
  return p.length > 1 && h.includes(` ${p} `);
};

/** Checks the whole title, brackets included: "(Cover)" and "[Remix]" count. */
export function isOtherVersion(songTitle, candidateTitle, songLanguage = null) {
  if (OTHER_VERSION.some((w) => containsPhrase(candidateTitle, w, flat) && !containsPhrase(songTitle, w, flat))) return true;
  if (!songLanguage) return false;
  const bracketed = [...String(candidateTitle).matchAll(/[([]([^)\]]*)[)\]]/g)].map((m) => flat(m[1]));
  return bracketed.some((part) => LANGUAGES.some((l) => l !== songLanguage && ` ${part} `.includes(` ${l} `)));
}

/** Name forms that count as the same artist: "The Dave Brubeck Quartet" ↔ "Dave Brubeck Quartet". */
const nameForms = (name) => {
  const c = clean(name);
  return c ? [...new Set([c, c.replace(/^the /, '')])] : [];
};
const squash = (s) => s.replace(/\s+/g, '');

/**
 * Scores one candidate. Returns { score, why } or null when the candidate must not be used.
 * @param {{title: string, artistNames: string[], composerNames?: string[], movieTitle?: string|null, durationSec?: number, language?: string|null}} song
 */
export function scoreCandidate(song, candidate) {
  if (!isPlayable(candidate)) return null;
  if (!titleMatches(song.title, candidate.title)) return null;
  if (isOtherVersion(song.title, candidate.title, song.language ?? null)) return null;

  const channel = candidate.sourceMeta?.channelTitle ?? candidate.artist ?? '';
  const channelClean = clean(channel);
  const artists = song.artistNames.flatMap(nameForms);
  const composers = (song.composerNames ?? []).flatMap(nameForms);
  // The channel must BE the artist's: "Arijit Singh", "Arijit Singh Official", "ArijitSinghVEVO".
  // A channel that merely contains the name ("Arijit Singh Hits", "Arijit Singh fans") is not.
  const ownChannel = artists.some((a) => channelClean === a || channelClean === `${a} official` || squash(channelClean) === squash(a));
  const artistTopic = artists.some((a) => channelClean === `${a} topic`);
  const composerTopic = composers.some((a) => channelClean === `${a} topic`);
  const artistInChannel = ownChannel || artistTopic;
  const artistInTitle = artists.some((a) => containsPhrase(candidate.title, a));
  const movieInTitle = song.movieTitle ? containsPhrase(candidate.title, song.movieTitle) : false;

  // Duration sanity (catalogue durations are approximate): rejects shorts and compilations.
  if (song.durationSec > 0 && candidate.duration > 0) {
    const ratio = candidate.duration / song.durationSec;
    if (ratio < 0.5 || ratio > 2.2) return null;
  }

  let score = 0;
  const why = [];
  if (candidate.provider === 'jamendo') {
    // On Jamendo the uploader IS the artist, so an artist match means the original, CC-licensed recording.
    if (!artistInChannel) return null;
    score += 90;
    why.push('artist’s own recording on Jamendo (Creative Commons)');
  } else if (candidate.provider === 'audius') {
    // Anyone can upload to Audius: only the artist's own account, verified by Audius, counts.
    if (!artistInChannel || !candidate.sourceMeta?.verified) return null;
    score += 88;
    why.push('artist’s own verified upload on Audius (free, full length)');
  } else if (candidate.provider === 'archive') {
    // Netlabel releases on the Internet Archive: the release's own artist, Creative Commons licence.
    if (!artistInChannel || !candidate.rights?.license) return null;
    score += 86;
    why.push('artist’s own Creative Commons release on the Internet Archive');
  } else if (candidate.provider === 'youtube') {
    const isTopic = /\s-\s*topic$/i.test(channel) && artistTopic;
    const isComposerTopic = /\s-\s*topic$/i.test(channel) && composerTopic;
    const isLabel = isLabelChannel(channelClean);
    const vevo = squash(channelClean);
    const isVevo = vevo.endsWith('vevo') && artists.some((a) => vevo === `${squash(a)}vevo`);
    if (isTopic) {
      score += 90;
      why.push('official “Topic” channel (label-distributed original recording)');
    } else if (isComposerTopic) {
      score += 88;
      why.push('composer’s official “Topic” channel (label-distributed soundtrack recording)');
    } else if (isVevo) {
      score += 85;
      why.push('artist’s official VEVO channel');
    } else if (ownChannel) {
      score += 80;
      why.push('artist’s own channel');
    } else if (isLabel && (artistInTitle || movieInTitle)) {
      score += 75;
      why.push(`official label channel (${channel})`);
    } else {
      return null; // unknown uploader: not treated as authorised
    }
    if (candidate.sourceMeta?.licensedContent) score += 3;
  } else {
    return null;
  }

  if (movieInTitle) score += 3;
  if (song.durationSec > 0 && candidate.duration > 0) score += Math.max(0, 5 - Math.abs(candidate.duration - song.durationSec) / 30);
  return { score, why: why.join('; ') };
}

/**
 * Picks the best authorised source. On equal confidence a licensed direct-audio file wins
 * (no video required on screen); otherwise the higher-confidence original wins.
 * @returns {{status: 'resolved', source: object, why: string, score: number} | {status: 'unavailable', reason: string, considered: number}}
 */
export function selectSource(song, candidates = []) {
  const ranked = rankSources(song, candidates);
  if (!ranked.length) return { status: 'unavailable', reason: 'no_authorized_match', considered: candidates.length };
  const best = ranked[0];
  return { status: 'resolved', source: best.candidate, why: best.result.why, score: Math.round(best.result.score), alternates: ranked.slice(1, 4).map((r) => r.candidate) };
}

/** Every acceptable candidate, best first (used for alternates when an embed is refused). */
export function rankSources(song, candidates = []) {
  return candidates
    .map((candidate) => ({ candidate, result: scoreCandidate(song, candidate) }))
    .filter((r) => r.result)
    .sort((a, b) => b.result.score - a.result.score || (a.candidate.playbackType === 'direct_audio' ? -1 : 1));
}

/** Builds the search query used to look for official versions of a catalogue song. */
export function sourceQuery(song) {
  return [song.title.replace(/\(.*?\)/g, '').trim(), song.artistNames[0], song.movieTitle].filter(Boolean).join(' ').slice(0, 120);
}

/** Open searches are limited to tracks of ordinary song length: no shorts, no jukeboxes or full albums. */
const SONG_LENGTH = { min: 60, max: 15 * 60 };

/**
 * For an open search ("all songs", not a catalogue song): keeps only uploads that are official
 * by their channel alone and are not another version of what was asked for. Accepted: YouTube's
 * auto-generated "<Artist> - Topic" channels (label-distributed recordings), VEVO channels, and
 * known record-label channels. Fan, lyric, cover and re-upload channels are left out.
 */
export function isOfficialUpload(candidate, query = '') {
  if (!candidate || candidate.provider !== 'youtube' || !isPlayable(candidate)) return false;
  if (isOtherVersion(query, candidate.title)) return false;
  if (candidate.duration > 0 && (candidate.duration < SONG_LENGTH.min || candidate.duration > SONG_LENGTH.max)) return false;
  const channel = candidate.sourceMeta?.channelTitle ?? '';
  const channelClean = clean(channel);
  if (!channelClean) return false;
  if (/\s-\s*topic$/i.test(channel)) return true;
  if (squash(channelClean).endsWith('vevo')) return true;
  return isLabelChannel(channelClean);
}
