import { Router } from 'express';
import { LibraryItem, ListeningHistory, Playlist } from '../models/index.js';
import { ensureCatalogueIds, ensureTracks, snapshotsFor } from '../services/catalogue.js';
import { validate } from '../middleware/validate.js';
import { library as schemas } from '../validators/schemas.js';
import { badRequest, ok } from '../utils/errors.js';
import { TRACK_ID } from '../validators/common.js';

async function libraryOf(userId) {
  const items = await LibraryItem.find({ userId }).sort({ createdAt: -1 }).lean();
  const pick = (kind) => items.filter((i) => i.kind === kind).map((i) => i.refId);
  const likedTrackIds = pick('track');
  return { likedTrackIds, savedAlbumIds: pick('album'), followedArtistIds: pick('artist'), savedMovieIds: pick('movie'), tracks: await snapshotsFor(likedTrackIds) };
}

export function libraryRoutes({ authenticate }) {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => ok(res, await libraryOf(req.user.id)));

  router.put('/:kind/:id', validate({ params: schemas.params, body: schemas.add }), async (req, res) => {
    const { kind, id } = req.params;
    if (kind === 'track') {
      if (!TRACK_ID.test(id)) throw badRequest('invalid_track', 'Invalid track id.');
      await ensureTracks([id], req.body.track ? [req.body.track] : []);
    } else ensureCatalogueIds(kind, [id]);
    await LibraryItem.updateOne({ userId: req.user.id, kind, refId: id }, { $setOnInsert: { userId: req.user.id, kind, refId: id } }, { upsert: true });
    return ok(res, { kind, id, saved: true });
  });

  router.delete('/:kind/:id', validate({ params: schemas.params }), async (req, res) => {
    await LibraryItem.deleteOne({ userId: req.user.id, kind: req.params.kind, refId: req.params.id });
    return ok(res, { kind: req.params.kind, id: req.params.id, saved: false });
  });

  /**
   * One-time merge of the guest library kept in this browser into the account (on first sign-in).
   * Everything is validated; duplicates are ignored, so running it twice is harmless.
   */
  router.post('/import', validate({ body: schemas.import }), async (req, res) => {
    const { likedTrackIds, savedAlbumIds, followedArtistIds, savedMovieIds, history, playlists, tracks } = req.body;
    const allTrackIds = [...likedTrackIds, ...history.map((h) => h.trackId), ...playlists.flatMap((p) => p.trackIds)];
    await ensureTracks(allTrackIds, tracks);
    ensureCatalogueIds('album', savedAlbumIds);
    ensureCatalogueIds('artist', followedArtistIds);
    ensureCatalogueIds('movie', savedMovieIds);
    const userId = req.user.id;
    const rows = [
      ...likedTrackIds.map((refId) => ({ kind: 'track', refId })),
      ...savedAlbumIds.map((refId) => ({ kind: 'album', refId })),
      ...followedArtistIds.map((refId) => ({ kind: 'artist', refId })),
      ...savedMovieIds.map((refId) => ({ kind: 'movie', refId })),
    ];
    if (rows.length) {
      await LibraryItem.bulkWrite(rows.map((r) => ({ updateOne: { filter: { userId, ...r }, update: { $setOnInsert: { userId, ...r } }, upsert: true } })), { ordered: false });
    }
    let historyAdded = 0;
    if (history.length && req.user.doc.settings.rememberHistory) {
      const existing = new Set((await ListeningHistory.find({ userId }, { trackId: 1, playedAt: 1 }).lean()).map((h) => `${h.trackId}|${h.playedAt.toISOString()}`));
      const fresh = history.filter((h) => !existing.has(`${h.trackId}|${new Date(h.at).toISOString()}`));
      if (fresh.length) await ListeningHistory.insertMany(fresh.map((h) => ({ userId, trackId: h.trackId, playedAt: new Date(h.at) })));
      historyAdded = fresh.length;
    }
    const existingTitles = new Set((await Playlist.find({ ownerId: userId }, { title: 1 }).lean()).map((p) => p.title));
    const newPlaylists = playlists.filter((p) => !existingTitles.has(p.title));
    if (newPlaylists.length) await Playlist.insertMany(newPlaylists.map((p) => ({ ownerId: userId, title: p.title, description: p.description, trackIds: p.trackIds })));
    return ok(res, { imported: { library: rows.length, history: historyAdded, playlists: newPlaylists.length }, library: await libraryOf(userId) });
  });

  return router;
}
