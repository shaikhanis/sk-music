import { Router } from 'express';
import { z } from 'zod';
import { CatalogueTrack, ListeningHistory } from '../models/index.js';
import { catalogue, engine } from '../services/catalogue.js';
import { validate } from '../middleware/validate.js';
import { trackId } from '../validators/common.js';
import { notFound, ok } from '../utils/errors.js';
import { dbState } from '../db/connect.js';

const brief = (t) => t && { id: t.id, title: t.title, artist: t.artist, artistIds: t.artistIds, album: t.album, year: t.year ?? null, language: t.language ?? null, durationSec: t.durationSec, provider: t.provider, playbackType: t.playbackType, playbackAvailability: t.playbackAvailability };

/** Catalogue metadata for API clients (web, future mobile). Discoverable ≠ playable: see playbackType. */
export function musicRoutes() {
  const router = Router();

  router.get('/search', validate({ query: z.object({ q: z.string().trim().min(1).max(120), limit: z.coerce.number().int().min(1).max(50).default(20) }) }), (req, res) => {
    const r = engine.search(req.validQuery.q, { limit: req.validQuery.limit });
    return ok(res, { tracks: catalogue.getTracks(r.trackIds).map(brief), artistIds: r.artistIds, movieIds: r.movieIds, albumIds: r.albumIds, didYouMean: r.didYouMean, notes: r.notes });
  });

  router.get('/suggest', validate({ query: z.object({ q: z.string().trim().min(1).max(60) }) }), (req, res) => ok(res, engine.suggest(req.validQuery.q)));

  /** Most played across SK in the last 7 days (anonymous counts), else editorial popularity. */
  router.get('/trending', async (_req, res) => {
    let ids = [];
    if (dbState() === 'up') {
      const rows = await ListeningHistory.aggregate([{ $match: { playedAt: { $gt: new Date(Date.now() - 7 * 86_400_000) } } }, { $group: { _id: '$trackId', plays: { $sum: 1 } } }, { $sort: { plays: -1 } }, { $limit: 30 }]);
      ids = rows.filter((r) => catalogue.getTrack(r._id)).map((r) => r._id);
    }
    const editorial = [...catalogue.allTracks()].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)).map((t) => t.id);
    const merged = [...new Set([...ids, ...editorial])].slice(0, 30);
    return ok(res, { source: ids.length ? 'listening' : 'editorial', tracks: catalogue.getTracks(merged).map(brief) });
  });

  /** Official new uploads approved by an admin (see jobs/syncReleases.js), then catalogue latest. */
  router.get('/releases', async (_req, res) => {
    const synced = dbState() === 'up' ? await CatalogueTrack.find({ source: 'sync', reviewStatus: 'approved' }).sort({ syncedAt: -1 }).limit(30).lean() : [];
    const latest = [...catalogue.allTracks()].filter((t) => t.year).sort((a, b) => b.year - a.year).slice(0, 30);
    return ok(res, { synced: synced.map((s) => s.track), catalogue: latest.map(brief) });
  });

  router.get('/tracks/:id', validate({ params: z.object({ id: trackId }) }), async (req, res) => {
    const local = catalogue.getTrack(req.params.id);
    if (local) return ok(res, local);
    const stored = dbState() === 'up' ? await CatalogueTrack.findOne({ trackId: req.params.id, reviewStatus: { $ne: 'rejected' } }).lean() : null;
    if (!stored) throw notFound('Track not found.');
    return ok(res, stored.track);
  });

  return router;
}
