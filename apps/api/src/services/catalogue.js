import { validateTrack } from '@sk/api-contracts';
import { createMusicEngine } from '@sk/music-engine';
import { CatalogueTrack } from '../models/index.js';
import { badRequest } from '../utils/errors.js';

/** The editorial catalogue (metadata only) shared with the web app. */
export const engine = createMusicEngine();
export const catalogue = engine.catalogue;

const isExternal = (id) => /^(youtube|jamendo):/.test(id);

/**
 * Makes sure every referenced track exists: catalogue ids must be in the catalogue; provider ids
 * must already be stored or arrive as a contract-valid snapshot (which is then stored).
 * Snapshots claiming playback rights they cannot have are rejected by validateTrack.
 */
export async function ensureTracks(ids, snapshots = []) {
  const unique = [...new Set(ids)];
  const external = unique.filter(isExternal);
  const unknownCatalogue = unique.filter((id) => !isExternal(id) && !catalogue.getTrack(id));
  if (unknownCatalogue.length) throw badRequest('unknown_track', 'Some songs are not in the catalogue.', unknownCatalogue.slice(0, 10).map((id) => ({ field: id, message: 'unknown' })));
  if (!external.length) return;

  const byId = new Map(snapshots.map((t) => [t.id, t]));
  const stored = new Set((await CatalogueTrack.find({ trackId: { $in: external } }, { trackId: 1 }).lean()).map((t) => t.trackId));
  const missing = external.filter((id) => !stored.has(id));
  const toStore = [];
  for (const id of missing) {
    const snap = byId.get(id);
    const problems = snap ? validateTrack(snap) : ['missing snapshot'];
    if (problems.length || snap.provider !== id.split(':')[0]) throw badRequest('invalid_track', 'A provider song could not be verified.', [{ field: id, message: problems[0] ?? 'provider mismatch' }]);
    toStore.push({ updateOne: { filter: { trackId: id }, update: { $setOnInsert: { trackId: id, provider: snap.provider, track: snap, source: 'user' } }, upsert: true } });
  }
  if (toStore.length) await CatalogueTrack.bulkWrite(toStore, { ordered: false });
}

/** Snapshots for the provider tracks among `ids` (so other devices can show them). */
export async function snapshotsFor(ids) {
  const external = [...new Set(ids)].filter(isExternal);
  if (!external.length) return [];
  return (await CatalogueTrack.find({ trackId: { $in: external }, reviewStatus: { $ne: 'rejected' } }, { track: 1 }).lean()).map((t) => t.track);
}

export function ensureCatalogueIds(kind, ids) {
  const get = { album: catalogue.getAlbum, artist: catalogue.getArtist, movie: catalogue.getMovie }[kind];
  const unknown = ids.filter((id) => !get(id));
  if (unknown.length) throw badRequest('unknown_item', `Some ${kind}s are not in the catalogue.`);
}
