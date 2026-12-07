import { createMusicEngine } from '@sk/music-engine';

/**
 * The single music engine instance for the web app. Components talk to the catalogue,
 * search and recommendations through this module, never to a provider directly.
 * Phase 3 replaces the synchronous demo catalogue with API-backed queries behind the same names.
 */
export const engine = createMusicEngine();
export const catalogue = engine.catalogue;

export const getTrack = (id) => catalogue.getTrack(id);
export const artistNames = (ids) => catalogue.names(ids);
