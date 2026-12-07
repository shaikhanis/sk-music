import { Router } from 'express';
import { ListeningHistory, SearchHistory } from '../models/index.js';
import { ensureTracks, snapshotsFor } from '../services/catalogue.js';
import { validate } from '../middleware/validate.js';
import { history as schemas } from '../validators/schemas.js';
import { pagination } from '../validators/common.js';
import { ok } from '../utils/errors.js';

export function historyRoutes({ authenticate }) {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: pagination }), async (req, res) => {
    const { limit, before } = req.validQuery;
    const items = await ListeningHistory.find({ userId: req.user.id, ...(before ? { playedAt: { $lt: new Date(before) } } : {}) })
      .sort({ playedAt: -1 })
      .limit(limit + 1)
      .lean();
    const page = items.slice(0, limit).map((h) => ({ trackId: h.trackId, provider: h.provider, at: h.playedAt }));
    return ok(res, { items: page, nextBefore: items.length > limit ? page.at(-1).at : null, tracks: await snapshotsFor(page.map((h) => h.trackId)) });
  });

  /** Recorded only while the listener allows it (Settings → Privacy). */
  router.post('/', validate({ body: schemas.add }), async (req, res) => {
    if (!req.user.doc.settings.rememberHistory) return ok(res, { recorded: false });
    await ensureTracks([req.body.trackId], req.body.track ? [req.body.track] : []);
    const last = await ListeningHistory.findOne({ userId: req.user.id }).sort({ playedAt: -1 }).lean();
    // The same song reported twice within a minute (e.g. two tabs) counts once.
    if (last?.trackId === req.body.trackId && Date.now() - last.playedAt.getTime() < 60_000) return ok(res, { recorded: false });
    await ListeningHistory.create({ userId: req.user.id, trackId: req.body.trackId, provider: req.body.provider ?? null });
    return ok(res, { recorded: true }, 201);
  });

  router.delete('/', async (req, res) => {
    const { deletedCount } = await ListeningHistory.deleteMany({ userId: req.user.id });
    return ok(res, { deleted: deletedCount });
  });

  router.get('/searches', async (req, res) => {
    const items = await SearchHistory.find({ userId: req.user.id }).sort({ searchedAt: -1 }).limit(20).lean();
    return ok(res, items.map((s) => ({ query: s.query, at: s.searchedAt })));
  });

  router.post('/searches', validate({ body: schemas.search }), async (req, res) => {
    if (!req.user.doc.settings.rememberSearches) return ok(res, { recorded: false });
    await SearchHistory.deleteMany({ userId: req.user.id, query: req.body.query });
    await SearchHistory.create({ userId: req.user.id, query: req.body.query });
    return ok(res, { recorded: true }, 201);
  });

  router.delete('/searches', async (req, res) => {
    const { deletedCount } = await SearchHistory.deleteMany({ userId: req.user.id });
    return ok(res, { deleted: deletedCount });
  });

  return router;
}
