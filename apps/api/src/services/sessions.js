import { Session } from '../models/index.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { deviceLabel } from '../utils/privacy.js';

const KEEP_PREVIOUS = 5;

export async function createSession(userId, { userAgent, ttlMs }) {
  const token = randomToken();
  const session = await Session.create({ userId, tokenHash: sha256(token), device: deviceLabel(userAgent), expiresAt: new Date(Date.now() + ttlMs) });
  return { session, token };
}

/**
 * Exchanges a refresh token for a new one.
 * - Unknown token → null.
 * - A token that was already rotated (replay, e.g. a stolen copy) → the whole session is
 *   revoked and `reused: true` is returned so the caller can audit it.
 */
export async function rotateSession(token, { ttlMs }) {
  const hash = sha256(String(token));
  const now = new Date();
  const next = randomToken();
  const session = await Session.findOneAndUpdate(
    { tokenHash: hash, revokedAt: null, expiresAt: { $gt: now } },
    [
      {
        $set: {
          previousHashes: { $slice: [{ $concatArrays: [['$tokenHash'], '$previousHashes'] }, KEEP_PREVIOUS] },
          tokenHash: sha256(next),
          lastUsedAt: now,
          expiresAt: new Date(now.getTime() + ttlMs),
        },
      },
    ],
    { returnDocument: 'after', updatePipeline: true },
  );
  if (session) return { session, token: next };

  const replayed = await Session.findOneAndUpdate({ previousHashes: hash, revokedAt: null }, { $set: { revokedAt: now, revokedReason: 'refresh_token_reuse' } }, { returnDocument: 'after' });
  if (replayed) return { reused: true, session: replayed };
  return null;
}

export async function revokeSession(filter, reason) {
  return Session.updateMany({ ...filter, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
}

export const activeSession = (sessionId) => Session.findOne({ _id: sessionId, revokedAt: null, expiresAt: { $gt: new Date() } }).lean();
