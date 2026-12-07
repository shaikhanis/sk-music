import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { loadConfig } from './config/env.js';
import { connectDb } from './db/connect.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { createLimiters } from './middleware/rateLimits.js';
import { requestContext } from './middleware/requestContext.js';
import { rejectOperatorKeys } from './middleware/security.js';
import { createAiService } from './services/ai.js';
import { createEmailService } from './services/email.js';
import { adminRoutes } from './routes/admin.js';
import { aiRoutes } from './routes/ai.js';
import { authRoutes } from './routes/auth.js';
import { familyRoutes } from './routes/family.js';
import { healthRoutes } from './routes/health.js';
import { historyRoutes } from './routes/history.js';
import { jobRoutes } from './routes/jobs.js';
import { libraryRoutes } from './routes/library.js';
import { musicRoutes } from './routes/music.js';
import { notificationRoutes } from './routes/notifications.js';
import { playlistRoutes } from './routes/playlists.js';
import { providerRoutes } from './routes/providers.js';
import { userRoutes } from './routes/users.js';
import { unavailable } from './utils/errors.js';

/**
 * SK Music Universe API (v1). The same app runs as a standalone Node server (src/server.js),
 * inside the Vite dev/preview servers, and as a Vercel function (api/v1/[...path].js).
 */
export function createApp({ config = loadConfig(), log = console, quiet = false, fetchImpl } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy === 'loopback' ? 'loopback' : Number(config.trustProxy) || config.trustProxy);
  app.set('query parser', 'simple');

  const limiters = createLimiters({ disabled: config.env === 'test' });
  const email = createEmailService(config, { fetchImpl, log });
  const ai = createAiService(config, { fetchImpl });
  const ctx = { config, limiters, email, ai, authenticate: authenticate(config), authenticateOptional: authenticate(config, { optional: true }) };

  app.use(requestContext({ log, quiet }));
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-origin' } }));
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // CORS only for explicitly allowed origins (separate frontend hosting). Same-origin needs none.
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && config.origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
        res.setHeader('Access-Control-Max-Age', '600');
        return res.status(204).end();
      }
    }
    return next();
  });
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use(rejectOperatorKeys);
  app.use('/api/v1', limiters.general);

  const v1 = express.Router();
  v1.use('/health', healthRoutes(ctx));
  v1.use('/music', musicRoutes(ctx));
  v1.use('/providers', providerRoutes(ctx));
  v1.use('/ai', aiRoutes(ctx));
  /** Whether accounts work in this deployment (lets the app skip sign-in UI cleanly). */
  v1.get('/accounts', (_req, res) => res.json({ ok: true, data: { available: Boolean(config.mongoUri && config.jwtSecret) } }));

  // Everything below needs the database.
  v1.use(async (_req, _res, next) => {
    if (!config.mongoUri) return next(unavailable('database_not_configured', 'Accounts are not available: no database is configured on this server.'));
    await connectDb(config.mongoUri);
    return next();
  });
  v1.use('/auth', authRoutes(ctx));
  v1.use('/users', userRoutes(ctx));
  v1.use('/library', libraryRoutes(ctx));
  v1.use('/history', historyRoutes(ctx));
  v1.use('/playlists', playlistRoutes(ctx));
  v1.use('/family', familyRoutes(ctx));
  v1.use('/notifications', notificationRoutes(ctx));
  v1.use('/admin', adminRoutes(ctx));
  v1.use('/jobs', jobRoutes(ctx));

  app.use('/api/v1', v1);
  app.use('/api/v1', notFoundHandler);
  app.use(errorHandler);

  // Warm the connection for health checks without blocking startup.
  if (config.mongoUri) connectDb(config.mongoUri).catch(() => log.warn('[api] database not reachable yet'));
  if (config.ephemeralSecret && !quiet) log.warn('[api] JWT_ACCESS_SECRET not set: using a temporary development secret.');
  return app;
}

export { loadConfig };
