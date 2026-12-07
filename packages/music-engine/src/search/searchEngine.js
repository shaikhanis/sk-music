import { DECADES_BY_ID, GENRES_BY_ID, LANGUAGES_BY_ID, MOODS_BY_ID, editDistance, normalize } from '@sk/shared';
import { createQueryParser, stripFiller } from './queryParser.js';

const TRACK_FIELDS = [
  ['title', 10],
  ['artists', 6],
  ['movie', 6],
  ['album', 4],
  ['composers', 4],
  ['lyricists', 3],
];

/** Scores how well `text` matches a normalised field value (0 = no match). */
function matchScore(field, text) {
  if (!field || !text) return 0;
  if (field === text) return 1;
  if (field.startsWith(text)) return 0.85;
  const words = text.split(' ');
  const fieldWords = field.split(' ');
  if (words.every((w) => fieldWords.some((fw) => fw.startsWith(w)))) return 0.7;
  if (field.includes(text)) return 0.6;
  const matched = words.filter((w) => w.length > 2 && fieldWords.some((fw) => fw.startsWith(w) || (w.length > 3 && editDistance(w, fw, 1) <= 1)));
  return matched.length ? (0.45 * matched.length) / words.length : 0;
}

/** Close moods a listener usually accepts together ("sad" includes heartbreak songs). */
const MOOD_NEIGHBOURS = { sad: ['heartbreak'], heartbreak: ['sad'], relax: ['peaceful'], peaceful: ['relax'] };

function passesFilters(track, parsed) {
  const f = parsed.filters;
  const moods = f.mood ? [f.mood, ...(MOOD_NEIGHBOURS[f.mood] ?? [])] : null;
  if (parsed.artistIds.length && !parsed.artistIds.some((id) => track.artistIds.includes(id) || track.composerIds.includes(id))) return false;
  if (parsed.movieId && track.movieId !== parsed.movieId) return false;
  if (moods && !moods.some((m) => track.moods.includes(m))) return false;
  if (f.genre && !track.genres.includes(f.genre)) return false;
  if (f.decade && track.decade !== f.decade) return false;
  if (f.language === 'international' && track.region !== 'global') return false;
  if (f.language && f.language !== 'international' && track.language !== f.language) return false;
  if (f.yearFrom && !(track.year >= f.yearFrom)) return false;
  if (f.yearTo && !(track.year <= f.yearTo)) return false;
  return true;
}

/**
 * Provider-independent unified search over a catalogue.
 * Returns grouped results so the UI can render categories without knowing providers.
 */
export function createSearchEngine(catalogue) {
  const parse = createQueryParser(catalogue);

  const trackDocs = catalogue.allTracks().map((track) => ({
    track,
    fields: {
      title: normalize(track.title),
      artists: normalize(catalogue.names(track.artistIds).join(' ')),
      movie: normalize(catalogue.getMovie(track.movieId)?.title ?? ''),
      album: normalize(catalogue.getAlbum(track.albumId)?.title ?? ''),
      composers: normalize(catalogue.names(track.composerIds).join(' ')),
      lyricists: normalize(catalogue.names(track.lyricistIds).join(' ')),
    },
  }));

  const entityDocs = [
    ...catalogue.allArtists().map((a) => ({ type: 'artist', id: a.id, label: a.name, key: normalize(a.name), weight: a.featured ? 1.2 : 1 })),
    ...catalogue.allMovies().map((m) => ({ type: 'movie', id: m.id, label: m.title, key: normalize([m.title, ...m.aliases].join(' ')), weight: 1.1 })),
    ...catalogue.allAlbums().filter((a) => a.type !== 'soundtrack').map((a) => ({ type: 'album', id: a.id, label: a.title, key: normalize(a.title), weight: 1 })),
    ...catalogue.allPlaylists().map((p) => ({ type: 'playlist', id: p.id, label: p.title, key: normalize(`${p.title} ${p.description}`), weight: 0.9 })),
    // People who only compose or write lyrics are still searchable ("Gulzar", "Pritam").
    ...[...new Set(catalogue.allTracks().flatMap((t) => [...t.composerIds, ...t.lyricistIds]))]
      .map((id) => catalogue.getArtist(id))
      .filter((a) => a && a.trackIds.length === 0 && !a.featured)
      .map((a) => ({ type: 'artist', id: a.id, label: a.name, key: normalize(a.name), weight: 0.8 })),
  ];

  function scoreTracks(text, candidates) {
    return candidates
      .map((doc) => {
        let score = 0;
        for (const [field, weight] of TRACK_FIELDS) score = Math.max(score, matchScore(doc.fields[field], text) * weight);
        return { track: doc.track, score: score + doc.track.popularity / 400 };
      })
      .filter((r) => r.score > 0.5)
      .sort((a, b) => b.score - a.score);
  }

  function collectionsFor(parsed) {
    const out = [];
    const f = parsed.filters;
    if (f.mood) out.push({ kind: 'mood', id: f.mood, label: MOODS_BY_ID[f.mood].label });
    if (f.language) out.push({ kind: 'language', id: f.language, label: LANGUAGES_BY_ID[f.language].label });
    if (f.genre) out.push({ kind: 'genre', id: f.genre, label: GENRES_BY_ID[f.genre].label });
    if (f.decade) out.push({ kind: 'decade', id: f.decade, label: DECADES_BY_ID[f.decade].label });
    return out;
  }

  function search(query, { limit = 50 } = {}) {
    const parsed = parse(query);
    const notes = [];
    const fullText = stripFiller(query);
    let tracks = [];

    if (parsed.structured) {
      const byPopularity = (a, b) => b.popularity - a.popularity;
      let candidates = trackDocs.filter((d) => passesFilters(d.track, parsed));
      let ordered = candidates.map((d) => d.track).sort(byPopularity);
      // A single year with few matches is followed by the rest of its decade
      // ("Best Hindi songs from 1990"), keeping exact-year songs first.
      const year = parsed.filters.yearFrom;
      if (candidates.length < 6 && year && year === parsed.filters.yearTo) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        const widened = { ...parsed, filters: { ...parsed.filters, yearFrom: undefined, yearTo: undefined, decade } };
        const more = trackDocs.filter((d) => passesFilters(d.track, widened) && !candidates.includes(d));
        if (more.length) {
          notes.push(`${candidates.length ? `Only ${candidates.length} from ${year}` : `Nothing from ${year}`} in the catalogue, so SK added more from the ${decade}.`);
          candidates = [...candidates, ...more];
          ordered = [...ordered, ...more.map((d) => d.track).sort(byPopularity)];
        }
      }
      tracks = parsed.text ? scoreTracks(parsed.text, candidates).map((r) => r.track) : ordered;
      if (parsed.text && tracks.length === 0) tracks = ordered;
    } else if (parsed.text) {
      tracks = scoreTracks(parsed.text, trackDocs).map((r) => r.track);
    }

    const entityText = fullText || parsed.text;
    const entities = entityText
      ? entityDocs
          .map((doc) => ({ ...doc, score: matchScore(doc.key, entityText) * doc.weight }))
          .filter((doc) => doc.score >= 0.5)
          .sort((a, b) => b.score - a.score)
      : [];

    const pick = (type) => entities.filter((e) => e.type === type).map((e) => e.id);
    const artistIds = [...new Set([...parsed.artistIds, ...pick('artist')])].slice(0, 12);
    const movieIds = [...new Set([...(parsed.movieId ? [parsed.movieId] : []), ...pick('movie')])].slice(0, 12);
    const albumIds = pick('album').slice(0, 12);
    const playlistIds = pick('playlist').slice(0, 12);

    let top = null;
    const exactEntity = entities.find((e) => normalize(e.label) === entityText);
    const exactTrack = tracks.find((t) => normalize(t.title) === entityText);
    if (exactEntity && !exactTrack) top = { type: exactEntity.type, id: exactEntity.id };
    else if (parsed.movieId && !parsed.artistIds.length && !parsed.text) top = { type: 'movie', id: parsed.movieId };
    else if (parsed.artistIds.length === 1 && !parsed.movieId && !Object.keys(parsed.filters).length && !parsed.text) {
      top = { type: 'artist', id: parsed.artistIds[0] };
    } else if (tracks.length) top = { type: 'track', id: tracks[0].id };
    else if (entities.length) top = { type: entities[0].type, id: entities[0].id };

    const total = tracks.length + artistIds.length + movieIds.length + albumIds.length + playlistIds.length;
    return {
      query: parsed.raw,
      parsed,
      notes,
      top,
      trackIds: tracks.slice(0, limit).map((t) => t.id),
      artistIds,
      movieIds,
      albumIds,
      playlistIds,
      collections: collectionsFor(parsed),
      total,
      didYouMean: total === 0 ? didYouMean(parsed.text || fullText) : [],
    };
  }

  function didYouMean(text) {
    if (!text) return [];
    const words = text.split(' ').filter((w) => w.length > 2);
    const candidates = [
      ...trackDocs.map((d) => ({ label: d.track.title, key: d.fields.title })),
      ...entityDocs.map((d) => ({ label: d.label, key: d.key })),
    ];
    return candidates
      .map((c) => {
        const keyWords = c.key.split(' ');
        const distance = words.reduce((sum, w) => sum + Math.min(...keyWords.map((k) => editDistance(w, k, 3))), 0);
        return { label: c.label, distance: distance / Math.max(words.length, 1) };
      })
      .filter((c) => c.distance <= 2)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 4)
      .map((c) => c.label)
      .filter((label, i, arr) => arr.indexOf(label) === i);
  }

  /** Instant type-ahead suggestions across every result category. */
  function suggest(query, limit = 7) {
    const text = normalize(query);
    if (text.length < 1) return [];
    const trackHits = scoreTracks(text, trackDocs)
      .slice(0, 4)
      .map(({ track }) => ({ type: 'track', id: track.id, label: track.title, sublabel: catalogue.names(track.artistIds).join(', ') }));
    const entityHits = entityDocs
      .map((doc) => ({ doc, score: matchScore(doc.key, text) * doc.weight }))
      .filter((h) => h.score >= 0.6)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ doc }) => ({ type: doc.type, id: doc.id, label: doc.label, sublabel: doc.type[0].toUpperCase() + doc.type.slice(1) }));
    return [...entityHits, ...trackHits].slice(0, limit);
  }

  return { search, suggest, parse };
}
