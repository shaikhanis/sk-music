/**
 * SK AI command schema.
 * The assistant (rule-based in Phase 1, LLM-backed from Phase 5) may only emit commands
 * that pass this validation. Commands are data: the client maps each intent to a fixed,
 * pre-written action. No free-form code is ever executed.
 */

export const COMMAND_INTENTS = {
  play: { params: ['query', 'filters', 'trackId', 'artistId', 'movieId', 'collection'] },
  pause: { params: [] },
  resume: { params: [] },
  next: { params: [] },
  previous: { params: [] },
  shuffle: { params: ['enabled'] },
  repeat: { params: ['mode'] },
  like: { params: [] },
  createPlaylist: { params: ['name', 'query'] },
  playRecent: { params: [] },
  volume: { params: ['direction', 'level'] },
  mute: { params: ['enabled'] },
  search: { params: ['query'] },
  // Conversation (added for the SK voice assistant). Each still maps to a fixed client action.
  wake: { params: [] }, // "SK" on its own: SK answers that it is listening
  stop: { params: [] }, // stop playback completely (pause keeps the place)
  nowPlaying: { params: ['aspect'] }, // "what is playing?" / "who sings this?" / "which movie is this from?"
  playIndex: { params: ['index'] }, // "play the second one" (0-based, from the last list SK showed)
  discover: { params: ['query', 'region', 'sort'] }, // "find new Pakistani songs": live search beyond the catalogue
  similar: { params: [] }, // "play something like this"
  playPlaylist: { params: ['name'] }, // "play my playlist" / "play my Evening Chai playlist"
  // Library and queue editing by voice, mood conversations and recommendations.
  addToPlaylist: { params: ['name'] }, // "add this song to Road Trip" (the song that is playing)
  removeFromPlaylist: { params: ['name'] }, // "remove this song from Road Trip"
  queue: { params: ['query'] }, // "add Kesariya to the queue"
  recommend: { params: [] }, // "recommend something": SK's on-device recommender
  mood: { params: ['mood'] }, // "mood thoda sad hai": SK asks what kind of music would help
  // Alexa-style voice control (added with the voice assistant upgrade). Still fixed client actions.
  seek: { params: ['seconds'] }, // "forward 30 seconds" (+), "10 second peeche" (−)
  restart: { params: [] }, // "play it again", "shuru se"
  clearQueue: { params: [] }, // "clear the queue"
  playNext: { params: ['query'] }, // "play Kesariya next"
  navigate: { params: ['page', 'query'] }, // "open settings", "Arijit Singh ka page kholo"
  sameArtist: { params: [] }, // "next song by the same singer"
  confirm: { params: ['answer'] }, // "yes" / "haan" / "no" / "nahi" to "Did you say Kesariya?"
  help: { params: [] },
  unknown: { params: ['reason'] },
};

const REPEAT_MODES = ['off', 'all', 'one'];
export const DISCOVER_REGIONS = ['any', 'indian', 'pakistani', 'regional', 'international'];
const VOLUME_DIRECTIONS = ['up', 'down', 'set'];
export const NAV_PAGES = ['home', 'search', 'explore', 'library', 'playlists', 'liked', 'history', 'settings', 'artist', 'movie', 'actors', 'queue', 'free', 'assistant'];
const NOW_PLAYING_ASPECTS = ['song', 'singer', 'movie'];
const FILTER_KEYS = ['mood', 'language', 'genre', 'decade', 'yearFrom', 'yearTo', 'artistId', 'movieId', 'composerId'];

/**
 * @param {{intent: string, params?: Record<string, unknown>}} command
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateCommand(command) {
  const errors = [];
  const spec = COMMAND_INTENTS[command?.intent];
  if (!spec) return { valid: false, errors: [`unknown intent "${command?.intent}"`] };
  const params = command.params ?? {};
  if (typeof params !== 'object' || Array.isArray(params)) errors.push('params must be an object');
  for (const key of Object.keys(params)) {
    if (!spec.params.includes(key)) errors.push(`param "${key}" is not allowed for ${command.intent}`);
  }
  if (params.mode !== undefined && !REPEAT_MODES.includes(params.mode)) errors.push('repeat mode is invalid');
  if (params.direction !== undefined && !VOLUME_DIRECTIONS.includes(params.direction)) errors.push('volume direction is invalid');
  if (params.seconds !== undefined && !(Number.isInteger(params.seconds) && params.seconds !== 0 && Math.abs(params.seconds) <= 600)) errors.push('seconds must be a non-zero integer from -600 to 600');
  if (params.page !== undefined && !NAV_PAGES.includes(params.page)) errors.push('page is invalid');
  if (params.answer !== undefined && !['yes', 'no'].includes(params.answer)) errors.push('answer must be yes or no');
  if (params.aspect !== undefined && !NOW_PLAYING_ASPECTS.includes(params.aspect)) errors.push('aspect is invalid');
  if (params.level !== undefined && !(Number.isFinite(params.level) && params.level >= 0 && params.level <= 1)) {
    errors.push('volume level must be between 0 and 1');
  }
  if (params.query !== undefined && (typeof params.query !== 'string' || params.query.length > 200)) {
    errors.push('query must be a string up to 200 characters');
  }
  if (params.name !== undefined && (typeof params.name !== 'string' || params.name.length > 80)) {
    errors.push('playlist name must be a string up to 80 characters');
  }
  if (params.index !== undefined && !(Number.isInteger(params.index) && params.index >= 0 && params.index < 50)) errors.push('index must be an integer from 0 to 49');
  if (params.mood !== undefined && !(typeof params.mood === 'string' && /^[a-z-]{2,20}$/.test(params.mood))) errors.push('mood is invalid');
  if (params.region !== undefined && !DISCOVER_REGIONS.includes(params.region)) errors.push('region is invalid');
  if (params.sort !== undefined && !['recent', 'relevance'].includes(params.sort)) errors.push('sort is invalid');
  if (params.filters !== undefined) {
    for (const key of Object.keys(params.filters)) {
      if (!FILTER_KEYS.includes(key)) errors.push(`filter "${key}" is not allowed`);
    }
  }
  return { valid: errors.length === 0, errors };
}
