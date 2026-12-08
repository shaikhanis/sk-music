import { MOODS_BY_ID, LANGUAGES_BY_ID, DECADES_BY_ID, GENRES_BY_ID, normalize } from '@sk/shared';

/** Phrases that mean "you choose" and map to an editorial mood. */
const VIBE_WORDS = [
  [/\b(beautiful|sundar|khoobsurat|soothing|soft)\b/u, 'peaceful'],
  [/\b(nostalgic|nostalgia|yaadein|yaad)\b/u, 'romantic'],
  [/\b(energetic|energy|pump|upbeat|josh)\b/u, 'motivation'],
  [/\b(chill|relaxing|calm)\b/u, 'relax'],
  [/\b(sleep|sleepy|neend|lori|lullaby|bedtime)\b/u, 'peaceful'],
  [/\b(study|studying|padhai|concentration)\b/u, 'focus'],
  [/\b(gym|exercise|running|kasrat)\b/u, 'workout'],
  [/\b(drive|driving|safar)\b/u, 'travel'],
];

function describe(parsed, catalogue) {
  const parts = [];
  const f = parsed.filters;
  if (f.mood) parts.push(MOODS_BY_ID[f.mood].label.toLowerCase());
  if (f.language) parts.push(LANGUAGES_BY_ID[f.language].label);
  if (f.genre) parts.push(GENRES_BY_ID[f.genre].label);
  parts.push('songs');
  if (parsed.artistIds.length) parts.push(`by ${catalogue.names(parsed.artistIds).join(' & ')}`);
  if (parsed.movieId) parts.push(`from ${catalogue.getMovie(parsed.movieId).title}`);
  if (f.decade) parts.push(`from the ${DECADES_BY_ID[f.decade].short}`);
  else if (f.yearFrom && f.yearFrom === f.yearTo) parts.push(`from ${f.yearFrom}`);
  else if (f.yearTo && !f.yearFrom) parts.push('from the classic era');
  else if (f.yearFrom && !f.yearTo) parts.push('— recent releases');
  return parts.join(' ');
}

/**
 * Resolves a natural-language play request into a playable result or a clarification.
 * @returns {{kind: 'play', trackIds: string[], label: string, startIndex?: number}
 *         | {kind: 'clarify', prompt: string, options: string[]}
 *         | {kind: 'none', message: string, suggestions: string[]}}
 */
export function resolvePlayRequest(query, { catalogue, searchEngine, recommender }) {
  let text = normalize(query);
  for (const [pattern, mood] of VIBE_WORDS) {
    if (pattern.test(text) && !/\b(romantic|sad|happy|party|workout|travel|focus|relax|devotional|peaceful)\b/u.test(text)) {
      text = text.replace(pattern, mood);
    }
  }
  const result = searchEngine.search(text);
  const { parsed } = result;

  // Specific song: check for several versions sharing a title ("Sunn Raha Hai", "Rimjhim Gire Sawan").
  if (!parsed.structured && result.trackIds.length) {
    const top = catalogue.getTrack(result.trackIds[0]);
    const base = catalogue.normalizedTitle(top);
    const versions = result.trackIds.filter((id) => catalogue.normalizedTitle(catalogue.getTrack(id)) === base);
    if (versions.length > 1) {
      return { kind: 'clarify', prompt: `I found ${versions.length} versions of “${top.title.replace(/\s*\(.*\)/, '')}”. Which one?`, options: versions };
    }
    const wanted = normalize(parsed.text);
    const prefixMatches = result.trackIds.filter((id) => catalogue.normalizedTitle(catalogue.getTrack(id)).startsWith(wanted));
    if (base === wanted || result.trackIds.length === 1 || (prefixMatches.length === 1 && prefixMatches[0] === top.id)) {
      const queue = [top.id, ...recommender.similarTracks(top.id, 14)];
      return { kind: 'play', trackIds: queue, label: `${top.title} and similar songs` };
    }
    // Several different songs match loosely: ask instead of guessing.
    const options = result.trackIds.slice(0, 4);
    if (options.length > 1 && parsed.text.split(' ').length <= 2) {
      return { kind: 'clarify', prompt: `Several songs match “${query}”. Which did you mean?`, options };
    }
    return { kind: 'play', trackIds: result.trackIds.slice(0, 25), label: `Songs matching “${query}”` };
  }

  if (parsed.structured && result.trackIds.length) {
    const artistOnly = parsed.artistIds.length === 1 && !parsed.movieId && !Object.keys(parsed.filters).length && !parsed.text;
    if (artistOnly) {
      const artist = catalogue.getArtist(parsed.artistIds[0]);
      return { kind: 'play', trackIds: recommender.artistRadio(artist.id, 25), label: `${artist.name} radio` };
    }
    const label = describe(parsed, catalogue);
    return { kind: 'play', trackIds: result.trackIds.slice(0, 30), label: label[0].toUpperCase() + label.slice(1) };
  }

  // One singer plus a filter that none of their songs match ("Atif Aslam old songs": his catalogue
  // songs are all after the classic era). Play that singer's songs, oldest first for "old",
  // and say so rather than pretending they matched.
  if (parsed.artistIds.length === 1 && !parsed.movieId && !result.trackIds.length) {
    const artist = catalogue.getArtist(parsed.artistIds[0]);
    const old = /\b(old|older|oldest|purane|purana|puraane|classic|classics|earliest|early)\b/u.test(normalize(query));
    const tracks = catalogue.getTracks(artist?.trackIds ?? []).sort((a, b) => (old ? (a.year ?? 9999) - (b.year ?? 9999) : b.popularity - a.popularity));
    if (tracks.length) {
      return {
        kind: 'play',
        trackIds: tracks.slice(0, 25).map((t) => t.id),
        label: old ? `${artist.name}’s earliest songs` : `songs by ${artist.name}`,
        note: `None of ${artist.name}’s songs in the SK catalogue match exactly, so I’m playing ${old ? 'the earliest ones first' : 'the most popular ones'}.`,
      };
    }
  }

  if (/\b(something|anything|kuch bhi|surprise)\b/u.test(normalize(query)) || !text) {
    const mix = recommender.moodMix({ mood: 'peaceful', minutes: 45 });
    return { kind: 'play', trackIds: mix.trackIds, label: 'Something beautiful, chosen by SK' };
  }

  return {
    kind: 'none',
    message: `I couldn’t find “${query}” in the SK demo catalogue.`,
    suggestions: result.didYouMean,
  };
}
