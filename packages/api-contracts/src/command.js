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
  help: { params: [] },
  unknown: { params: ['reason'] },
};

const REPEAT_MODES = ['off', 'all', 'one'];
const VOLUME_DIRECTIONS = ['up', 'down', 'set'];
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
  if (params.level !== undefined && !(Number.isFinite(params.level) && params.level >= 0 && params.level <= 1)) {
    errors.push('volume level must be between 0 and 1');
  }
  if (params.query !== undefined && (typeof params.query !== 'string' || params.query.length > 200)) {
    errors.push('query must be a string up to 200 characters');
  }
  if (params.name !== undefined && (typeof params.name !== 'string' || params.name.length > 80)) {
    errors.push('playlist name must be a string up to 80 characters');
  }
  if (params.filters !== undefined) {
    for (const key of Object.keys(params.filters)) {
      if (!FILTER_KEYS.includes(key)) errors.push(`filter "${key}" is not allowed`);
    }
  }
  return { valid: errors.length === 0, errors };
}
