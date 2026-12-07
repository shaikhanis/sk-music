import { Router } from 'express';
import { z } from 'zod';
import { Notification } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { objectId } from '../validators/common.js';
import { notFound, ok } from '../utils/errors.js';

export function notificationRoutes({ authenticate }) {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (req, res) => {
    const items = await Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50).lean();
    return ok(res, {
      unread: items.filter((n) => !n.readAt).length,
      items: items.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, link: n.link, data: n.data, read: Boolean(n.readAt), at: n.createdAt })),
    });
  });

  router.post('/:id/read', validate({ params: z.object({ id: objectId }) }), async (req, res) => {
    const { matchedCount } = await Notification.updateOne({ _id: req.params.id, userId: req.user.id }, { $set: { readAt: new Date() } });
    if (!matchedCount) throw notFound();
    return ok(res, { read: true });
  });

  router.post('/read-all', async (req, res) => {
    await Notification.updateMany({ userId: req.user.id, readAt: null }, { $set: { readAt: new Date() } });
    return ok(res, { read: true });
  });

  router.delete('/:id', validate({ params: z.object({ id: objectId }) }), async (req, res) => {
    await Notification.deleteOne({ _id: req.params.id, userId: req.user.id });
    return ok(res, { deleted: true });
  });

  return router;
}
