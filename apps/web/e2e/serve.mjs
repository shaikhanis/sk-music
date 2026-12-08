/**
 * End-to-end test server: an in-memory MongoDB plus `vite preview` of the production build,
 * with the real SK API (apps/api) mounted at /api/v1. Nothing here is used in production.
 * The JWT secret is random per run; the admin address uses the reserved .test domain.
 */
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { preview } from 'vite';

const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('sk-e2e');
process.env.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('base64url');
process.env.ADMIN_EMAILS = 'admin@example.test';
// "test" turns off rate limits (every e2e request comes from one address) and the Secure cookie flag (http://localhost).
process.env.NODE_ENV = 'test';

// `root` is explicit so this also works when started from the repository root (npm run preview:accounts).
const server = await preview({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
  preview: { port: 4173, strictPort: true },
});
server.printUrls();

async function stop() {
  await new Promise((resolve) => server.httpServer.close(resolve));
  await mongo.stop();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
