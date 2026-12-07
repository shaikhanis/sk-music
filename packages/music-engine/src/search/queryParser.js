import { DECADES, GENRES, LANGUAGES, MOODS, normalize } from '@sk/shared';

/** Words that carry no search meaning on their own (English, Hindi, Hinglish). */
const FILLER = new Set([
  'play', 'plays', 'playing', 'bajao', 'baja', 'bajaa', 'chalao', 'chala', 'sunao', 'suna', 'lagao', 'laga', 'do', 'dijiye',
  'song', 'songs', 'gaana', 'gaane', 'gana', 'gane', 'geet', 'track', 'tracks', 'music', 'hits', 'hit', 'superhits', 'superhit',
  'best', 'top', 'greatest', 'popular', 'famous', 'all', 'some', 'any', 'me', 'my', 'mujhe', 'please', 'pls', 'kuch', 'koi',
  'from', 'of', 'by', 'in', 'the', 'a', 'an', 'and', 'with', 'for', 'to', 'on', 'ke', 'ki', 'ka', 'se', 'wale', 'waale', 'vale',
  'show', 'find', 'search', 'give', 'get', 'list', 'want', 'listen', 'hear', 'i', 'am', 'feel', 'feeling', 'something', 'collection',
  'movie', 'film', 'picture', 'album', 'soundtrack', 'era', 'sk', 'hey', 'ok', 'okay', 'year', 'years',
  'बजाओ', 'सुनाओ', 'चलाओ', 'गाने', 'गाना', 'के', 'की', 'का', 'कुछ',
]);

const OLD_WORDS = new Set(['old', 'purane', 'purana', 'puraane', 'classic', 'classics', 'retro', 'evergreen', 'vintage', 'golden', 'पुराने']);
const NEW_WORDS = new Set(['new', 'latest', 'naye', 'naya', 'recent', 'fresh', 'नए']);

function aliasIndex(items, extra = () => []) {
  const entries = [];
  for (const item of items) {
    const words = new Set([item.id.replace(/-/g, ' '), normalize(item.label), ...(item.aliases ?? []).map(normalize), ...extra(item)]);
    for (const word of words) if (word) entries.push({ phrase: word, id: item.id });
  }
  return entries.sort((a, b) => b.phrase.length - a.phrase.length);
}

const MOOD_INDEX = aliasIndex(MOODS);
const GENRE_INDEX = aliasIndex(GENRES);
const LANGUAGE_INDEX = aliasIndex(LANGUAGES);
const DECADE_INDEX = aliasIndex(DECADES, (d) => [`${String(d.start).slice(2)}s`, `${d.start}s`, `${String(d.start).slice(2)} s`]);

const containsPhrase = (haystack, phrase) => new RegExp(`(^|\\s)${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'u').test(haystack);
const removePhrase = (haystack, phrase) =>
  haystack.replace(new RegExp(`(^|\\s)${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`, 'u'), ' ').replace(/\s+/g, ' ').trim();

function takeFirst(text, index) {
  for (const entry of index) {
    if (containsPhrase(text, entry.phrase)) return { id: entry.id, rest: removePhrase(text, entry.phrase) };
  }
  return null;
}

/**
 * Builds a parser bound to catalogue entities (artists and movies).
 * @returns {(query: string) => ParsedQuery}
 *
 * @typedef {Object} ParsedQuery
 * @property {string} raw
 * @property {string} text          Free text left after removing entities and filters
 * @property {string[]} artistIds
 * @property {string|null} movieId
 * @property {{mood?: string, language?: string, genre?: string, decade?: string, yearFrom?: number, yearTo?: number}} filters
 * @property {boolean} structured   True when entities or filters were detected
 */
export function createQueryParser(catalogue) {
  const entityIndex = [];
  for (const artist of catalogue.allArtists()) {
    entityIndex.push({ phrase: normalize(artist.name), type: 'artist', id: artist.id });
  }
  for (const movie of catalogue.allMovies()) {
    const title = normalize(movie.title);
    if (title.length >= 4) entityIndex.push({ phrase: title, type: 'movie', id: movie.id });
    for (const alias of movie.aliases) entityIndex.push({ phrase: normalize(alias), type: 'movie', id: movie.id });
  }
  entityIndex.sort((a, b) => b.phrase.length - a.phrase.length);
  const titleSet = new Set(catalogue.allTracks().map((t) => catalogue.normalizedTitle(t)));

  return function parseQuery(query) {
    const raw = String(query ?? '');
    let text = normalize(raw);
    const result = { raw, text: '', artistIds: [], movieId: null, filters: {}, structured: false };
    if (!text) return result;

    // An exact track title wins over entity and filter detection ("Play Love Story").
    const stripped = stripFiller(text);
    if (titleSet.has(normalize(raw)) || titleSet.has(stripped)) {
      result.text = titleSet.has(normalize(raw)) ? normalize(raw) : stripped;
      return result;
    }

    for (const entity of entityIndex) {
      if (!containsPhrase(text, entity.phrase)) continue;
      if (entity.type === 'artist' && !result.artistIds.includes(entity.id)) result.artistIds.push(entity.id);
      if (entity.type === 'movie' && !result.movieId) result.movieId = entity.id;
      text = removePhrase(text, entity.phrase);
    }

    const year = text.match(/(?:^|\s)(19[5-9]\d|20[0-2]\d)(?:\s|$)/);
    if (year) {
      result.filters.yearFrom = Number(year[1]);
      result.filters.yearTo = Number(year[1]);
      text = removePhrase(text, year[1]);
    }

    for (const [key, index] of [['decade', DECADE_INDEX], ['mood', MOOD_INDEX], ['language', LANGUAGE_INDEX], ['genre', GENRE_INDEX]]) {
      const hit = takeFirst(text, index);
      if (hit) {
        result.filters[key] = hit.id;
        text = hit.rest;
      }
    }

    const words = text.split(' ').filter(Boolean);
    if (words.some((w) => OLD_WORDS.has(w)) && !result.filters.decade && !result.filters.yearFrom) result.filters.yearTo = 1989;
    if (words.some((w) => NEW_WORDS.has(w)) && !result.filters.decade && !result.filters.yearFrom) result.filters.yearFrom = 2015;

    result.text = words.filter((w) => !FILLER.has(w) && !OLD_WORDS.has(w) && !NEW_WORDS.has(w)).join(' ');
    result.structured = result.artistIds.length > 0 || Boolean(result.movieId) || Object.keys(result.filters).length > 0;
    return result;
  };
}

export function stripFiller(text) {
  return normalize(text)
    .split(' ')
    .filter((w) => !FILLER.has(w))
    .join(' ');
}
