import { Router } from 'express';
import { STREAMING_PROVIDERS } from '@sk/music-engine';
import { ok } from '../utils/errors.js';

export function providerRoutes({ config }) {
  const router = Router();
  router.get('/', (_req, res) =>
    ok(res, {
      youtube: { search: Boolean(process.env.YOUTUBE_API_KEY), embed: true, links: true },
      jamendo: { search: Boolean(process.env.JAMENDO_CLIENT_ID) },
      uploads: { enabled: false, reason: 'User uploads need object storage and a copyright process (planned).' },
      ai: { provider: config.openai ? 'openai' : 'rules' },
      registry: STREAMING_PROVIDERS.map((p) => ({ id: p.id, name: p.name, playback: p.capabilities?.playback ?? p.playback ?? null, status: p.status })),
    }),
  );
  return router;
}
