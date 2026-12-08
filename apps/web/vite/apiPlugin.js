import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';

/**
 * Serves the repository's serverless functions (`/api/*`, deployed as Vercel functions)
 * from the Vite dev and preview servers, so local runs behave like production.
 *
 * Provider credentials are read from the repository-root `.env.local` / `.env` into
 * process.env of THIS Node process only. They are never VITE_-prefixed and never reach
 * the browser bundle.
 */
const ROUTES = {
  '/api/providers': 'api/providers.js',
  '/api/youtube/search': 'api/youtube/search.js',
  '/api/youtube/oembed': 'api/youtube/oembed.js',
  '/api/youtube/official': 'api/youtube/official.js',
  '/api/youtube/resolve': 'api/youtube/resolve.js',
  '/api/audius/search': 'api/audius/search.js',
  '/api/jamendo/search': 'api/jamendo/search.js',
  '/api/health/providers': 'api/health/providers.js',
};
// Dynamic Vercel routes: every path under the prefix goes to one function.
const PREFIX_ROUTES = [['/api/discover/', 'api/discover/[op].js']];
const SERVER_KEYS = ['YOUTUBE_API_KEY', 'JAMENDO_CLIENT_ID', 'MONGODB_URI', 'JWT_ACCESS_SECRET', 'ADMIN_EMAILS', 'RESEND_API_KEY', 'EMAIL_FROM', 'OPENAI_API_KEY', 'OPENAI_MODEL', 'CRON_SECRET', 'APP_ORIGINS', 'PUBLIC_APP_URL'];

/** The Express API (apps/api), created once on first use. */
let expressApp = null;
async function apiV1(repoRoot) {
  if (!expressApp) {
    const mod = await import(pathToFileURL(path.join(repoRoot, 'apps/api/src/app.js')).href);
    expressApp = mod.createApp();
  }
  return expressApp;
}

export function skApiPlugin({ repoRoot }) {
  const middleware = async (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    if (!pathname.startsWith('/api/')) return next();
    if (pathname.startsWith('/api/v1/')) {
      try {
        const app = await apiV1(repoRoot);
        return app(req, res);
      } catch {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: { code: 'server_error', message: 'The API failed to start.' } }));
        return undefined;
      }
    }
    const file = ROUTES[pathname] ?? PREFIX_ROUTES.find(([prefix]) => pathname.startsWith(prefix) && pathname.length > prefix.length)?.[1];
    if (!file) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: { code: 'not_found', message: 'Unknown API route.' } }));
      return undefined;
    }
    try {
      const mod = await import(pathToFileURL(path.join(repoRoot, file)).href);
      await mod.default(req, res);
    } catch {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: { code: 'server_error', message: 'The API failed.' } }));
      }
    }
    return undefined;
  };

  return {
    name: 'sk-api',
    config(_, { mode }) {
      const env = loadEnv(mode, repoRoot, '');
      for (const key of SERVER_KEYS) if (env[key] && !process.env[key]) process.env[key] = env[key];
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
