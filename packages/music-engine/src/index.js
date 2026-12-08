import { createCatalogue } from './catalogue/createCatalogue.js';
import { loadDemoCatalogueSource } from './providers/demo/index.js';
import { createProviderRegistry, DEMO_PROVIDER, PLANNED_PROVIDERS, STREAMING_PROVIDERS } from './providers/registry.js';
import { ITUNES_PROVIDER } from './providers/itunes.js';
import { ARCHIVE_PROVIDER } from './providers/archive.js';
import { ARTIST_PHOTOS, MOVIE_ART, TRACK_MEDIA } from './catalogue/media.js';
import { createRecommender } from './recommend/recommend.js';
import { createSearchEngine } from './search/searchEngine.js';
import { parseCommand } from './assistant/intentParser.js';
import { resolvePlayRequest } from './assistant/resolvePlay.js';
import { createFuzzyIndex } from './assistant/fuzzy.js';

export { createCatalogue, createProviderRegistry, createRecommender, createSearchEngine, parseCommand, resolvePlayRequest };
export { DEMO_PROVIDER, PLANNED_PROVIDERS, STREAMING_PROVIDERS };
export * from './providers/youtube.js';
export * from './providers/jamendo.js';
export * from './providers/itunes.js';
export * from './providers/archive.js';
export * from './providers/wikidata.js';
export * from './providers/audius.js';
export * from './playback/youtubeRank.js';
export * from './playback/resolveTrack.js';
export { SHELVES, SHELF_IDS, REGION_PAGES } from './discover/shelves.js';
export { createDialogue } from './assistant/dialogue.js';
export { createFuzzyIndex, similarity, FUZZY } from './assistant/fuzzy.js';
export * from './playback/selectSource.js';
export { OFFICIAL_VIDEOS, officialVideoFor } from './playback/officialVideos.js';
export { hasDevanagari, transliterate } from './assistant/transliterate.js';
export { trackSimilarity } from './recommend/recommend.js';

/**
 * Creates the SK music engine. Phase 1 registers only the demo provider; later phases
 * register more providers and merge their normalised catalogues behind the same API.
 */
export function createMusicEngine() {
  const registry = createProviderRegistry();
  registry.register(DEMO_PROVIDER);
  for (const streaming of STREAMING_PROVIDERS) registry.register(streaming);
  registry.register(ITUNES_PROVIDER);
  registry.register(ARCHIVE_PROVIDER);
  for (const planned of PLANNED_PROVIDERS) registry.register(planned);

  const catalogue = createCatalogue({
    provider: DEMO_PROVIDER,
    ...loadDemoCatalogueSource(),
    media: { tracks: TRACK_MEDIA, movies: MOVIE_ART, artists: ARTIST_PHOTOS },
  });
  const searchEngine = createSearchEngine(catalogue);
  const recommender = createRecommender(catalogue);
  // Names the voice assistant matches misheard words against (built on first use).
  let fuzzy = null;
  const fuzzyFind = (query, options) => {
    fuzzy ??= createFuzzyIndex([
      ...catalogue.allTracks().map((t) => ({ kind: 'track', id: t.id, name: t.title.replace(/\(.*?\)/g, '').trim() })),
      ...catalogue.allArtists().map((a) => ({ kind: 'artist', id: a.id, name: a.name })),
      ...catalogue.allMovies().map((m) => ({ kind: 'movie', id: m.id, name: m.title })),
      ...catalogue.allActors().map((a) => ({ kind: 'actor', id: a.id, name: a.name })),
    ]);
    return fuzzy(query, options);
  };

  return {
    registry,
    catalogue,
    search: searchEngine.search,
    suggest: searchEngine.suggest,
    parseQuery: searchEngine.parse,
    recommend: recommender,
    parseCommand,
    resolvePlay: (query) => resolvePlayRequest(query, { catalogue, searchEngine, recommender }),
    fuzzyFind,
  };
}
