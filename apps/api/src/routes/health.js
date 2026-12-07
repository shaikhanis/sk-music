import { Router } from 'express';
import mongoose from 'mongoose';
import { connectDb, dbState } from '../db/connect.js';

const started = Date.now();

/** Liveness + readiness. Reports configuration as booleans only. */
export function healthRoutes({ config, ai, email }) {
  const router = Router();
  router.get('/', async (_req, res) => {
    let db = 'not_configured';
    if (config.mongoUri) {
      try {
        await connectDb(config.mongoUri);
        db = dbState();
      } catch {
        db = 'down';
      }
    }
    if (db === 'up') {
      try {
        await mongoose.connection.db.admin().ping();
      } catch {
        db = 'down';
      }
    }
    const healthy = db === 'up' && Boolean(config.jwtSecret);
    res.status(healthy ? 200 : 503).json({
      ok: healthy,
      data: { status: healthy ? 'ok' : 'degraded', db, auth: Boolean(config.jwtSecret), email: email.configured, ai: ai.provider, uptimeSeconds: Math.round((Date.now() - started) / 1000), time: new Date().toISOString(), version: '0.2.0' },
    });
  });
  return router;
}
