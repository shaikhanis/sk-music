import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { ai as schemas } from '../validators/schemas.js';
import { ok } from '../utils/errors.js';

export function aiRoutes({ ai, limiters, authenticateOptional }) {
  const router = Router();
  router.get('/status', (_req, res) => ok(res, { provider: ai.provider }));
  router.post('/interpret', limiters.ai, authenticateOptional, validate({ body: schemas.interpret }), async (req, res) => ok(res, await ai.interpret(req.body.text)));
  return router;
}
