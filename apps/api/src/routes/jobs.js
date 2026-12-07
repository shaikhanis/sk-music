import { Router } from 'express';
import { syncReleases } from '../jobs/syncReleases.js';
import { safeEqual } from '../utils/crypto.js';
import { ok, unauthorized, unavailable } from '../utils/errors.js';

/** Scheduled jobs (Vercel Cron sends "Authorization: Bearer <CRON_SECRET>"). */
export function jobRoutes({ config }) {
  const router = Router();
  router.use((req, _res, next) => {
    if (!config.cronSecret) return next(unavailable('cron_not_configured', 'CRON_SECRET is not set.'));
    const header = req.get('authorization') ?? '';
    return safeEqual(header, `Bearer ${config.cronSecret}`) ? next() : next(unauthorized('Invalid job credentials.'));
  });
  router.get('/sync-releases', async (_req, res) => ok(res, await syncReleases({ config })));
  return router;
}
