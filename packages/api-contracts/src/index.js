export * from './track.js';
export * from './provider.js';
export * from './command.js';

/**
 * Standard REST envelope for the Phase 2 API.
 * @template T
 * @typedef {{ok: true, data: T, meta?: object} | {ok: false, error: {code: string, message: string}}} ApiResponse
 */
export const ok = (data, meta) => (meta ? { ok: true, data, meta } : { ok: true, data });
export const fail = (code, message) => ({ ok: false, error: { code, message } });
