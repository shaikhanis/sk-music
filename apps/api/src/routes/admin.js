import { Router } from 'express';
import { z } from 'zod';
import { AuditLog, CatalogueTrack, Family, ListeningHistory, Playlist, Session, SyncRun, User } from '../models/index.js';
import { audit } from '../services/audit.js';
import { catalogue } from '../services/catalogue.js';
import { revokeSession } from '../services/sessions.js';
import { syncReleases } from '../jobs/syncReleases.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { admin as schemas } from '../validators/schemas.js';
import { objectId, trackId } from '../validators/common.js';
import { badRequest, notFound, ok } from '../utils/errors.js';
import { maskEmail } from '../utils/privacy.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every route here requires an authenticated admin, enforced on the server. */
export function adminRoutes({ config, authenticate }) {
  const router = Router();
  router.use(authenticate, requireRole('admin'));

  router.get('/stats', async (_req, res) => {
    const week = new Date(Date.now() - 7 * 86_400_000);
    const [users, admins, suspended, activeSessions, playlists, families, playsWeek, newUsersWeek, top] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ status: 'suspended' }),
      Session.countDocuments({ revokedAt: null, expiresAt: { $gt: new Date() } }),
      Playlist.countDocuments(),
      Family.countDocuments(),
      ListeningHistory.countDocuments({ playedAt: { $gt: week } }),
      User.countDocuments({ createdAt: { $gt: week } }),
      ListeningHistory.aggregate([{ $match: { playedAt: { $gt: week } } }, { $group: { _id: '$trackId', plays: { $sum: 1 } } }, { $sort: { plays: -1 } }, { $limit: 10 }]),
    ]);
    return ok(res, { users, admins, suspended, activeSessions, playlists, families, playsWeek, newUsersWeek, topTracks: top.map((t) => ({ trackId: t._id, title: catalogue.getTrack(t._id)?.title ?? t._id, plays: t.plays })) });
  });

  router.get('/users', validate({ query: schemas.users }), async (req, res) => {
    const { q, page, limit } = req.validQuery;
    const filter = q ? { $or: [{ displayName: { $regex: escapeRegex(q), $options: 'i' } }, { email: { $regex: `^${escapeRegex(q.toLowerCase())}` } }] } : {};
    const [total, list] = await Promise.all([User.countDocuments(filter), User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean()]);
    return ok(res, { total, page, limit, items: list.map((u) => ({ id: String(u._id), email: maskEmail(u.email), displayName: u.displayName, role: u.role, status: u.status, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt })) });
  });

  router.patch('/users/:id', validate({ params: z.object({ id: objectId }), body: schemas.updateUser }), async (req, res) => {
    if (req.params.id === req.user.id) throw badRequest('invalid_target', 'You cannot change your own role or status.');
    const user = await User.findById(req.params.id);
    if (!user) throw notFound('User not found.');
    if (req.body.role === 'user' && user.role === 'admin' && (await User.countDocuments({ role: 'admin', status: 'active' })) <= 1) throw badRequest('last_admin', 'At least one active admin is required.');
    Object.assign(user, req.body);
    await user.save();
    if (req.body.status === 'suspended' || req.body.role) await revokeSession({ userId: user._id }, req.body.status === 'suspended' ? 'suspended' : 'role_changed');
    await audit(req, 'admin.user_updated', { targetType: 'user', targetId: user._id, meta: req.body });
    return ok(res, { id: user.id, role: user.role, status: user.status });
  });

  router.get('/audit', validate({ query: schemas.audit }), async (req, res) => {
    const { action, page, limit } = req.validQuery;
    const filter = action ? { action } : {};
    const [total, items] = await Promise.all([AuditLog.countDocuments(filter), AuditLog.find(filter).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean()]);
    return ok(res, { total, page, limit, items: items.map((a) => ({ id: String(a._id), action: a.action, actorId: a.actorId ? String(a.actorId) : null, targetType: a.targetType, targetId: a.targetId, meta: a.meta, at: a.at })) });
  });

  router.get('/providers', async (_req, res) => {
    const runs = await SyncRun.find().sort({ startedAt: -1 }).limit(10).lean();
    return ok(res, {
      youtube: { search: Boolean(config.youtubeKey), embed: true },
      jamendo: { search: Boolean(process.env.JAMENDO_CLIENT_ID) },
      email: Boolean(config.email),
      ai: config.openai ? 'openai' : 'rules',
      cron: Boolean(config.cronSecret),
      syncRuns: runs.map((r) => ({ job: r.job, status: r.status, message: r.message, added: r.added, startedAt: r.startedAt, finishedAt: r.finishedAt })),
    });
  });

  router.get('/catalogue', async (_req, res) => {
    const [stored, pending] = await Promise.all([CatalogueTrack.aggregate([{ $group: { _id: { source: '$source', review: '$reviewStatus' }, n: { $sum: 1 } } }]), CatalogueTrack.find({ reviewStatus: 'pending' }).sort({ syncedAt: -1 }).limit(50).lean()]);
    return ok(res, { editorial: catalogue.stats(), stored: stored.map((s) => ({ ...s._id, count: s.n })), pending: pending.map((p) => ({ trackId: p.trackId, title: p.track.title, artist: p.track.artist, channel: p.track.sourceMeta?.channelTitle ?? null, syncedAt: p.syncedAt })) });
  });

  router.patch('/catalogue/:trackId', validate({ params: z.object({ trackId }), body: schemas.review }), async (req, res) => {
    const { matchedCount } = await CatalogueTrack.updateOne({ trackId: req.params.trackId }, { reviewStatus: req.body.status });
    if (!matchedCount) throw notFound('Track not found.');
    await audit(req, 'admin.catalogue_review', { targetType: 'track', targetId: req.params.trackId, meta: req.body });
    return ok(res, { trackId: req.params.trackId, reviewStatus: req.body.status });
  });

  router.post('/jobs/sync-releases', async (req, res) => {
    const result = await syncReleases({ config });
    await audit(req, 'admin.sync_triggered', { meta: result });
    return ok(res, result);
  });

  return router;
}
