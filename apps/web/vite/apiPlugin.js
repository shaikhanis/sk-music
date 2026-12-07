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
  '/api/jamendo/search': 'api/jamendo/search.js',
};
const SERVER_KEYS = ['YOUTUBE_API_KEY', 'JAMENDO_CLIENT_ID'];

export function skApiPlugin({ repoRoot }) {
  const middleware = async (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    if (!pathname.startsWith('/api/')) return next();
    const file = ROUTES[pathname];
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
