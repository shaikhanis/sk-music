import { createApp, loadConfig } from './app.js';

/** Standalone API server (Render, Railway, Fly.io, a VM, or local development). */
const config = loadConfig();
const app = createApp({ config });
const server = app.listen(config.port, () => console.info(`[api] listening on http://localhost:${config.port}/api/v1 (${config.env})`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
