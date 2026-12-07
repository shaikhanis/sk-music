import { connectDb } from '../db/connect.js';
import { User } from '../models/index.js';
import { activeSession } from '../services/sessions.js';
import { verifyAccessToken } from '../services/tokens.js';
import { forbidden, unauthorized, unavailable } from '../utils/errors.js';

/**
 * Bearer access token → req.user. The session is checked on every request, so signing out,
 * revoking a device or suspending an account takes effect immediately.
 */
export function authenticate(config, { optional = false } = {}) {
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) return optional ? next() : next(unauthorized());
    if (!config.jwtSecret || !config.mongoUri) return optional ? next() : next(unavailable('auth_not_configured', 'Accounts are not configured on this server.'));
    await connectDb(config.mongoUri);
    let claims;
    try {
      claims = await verifyAccessToken(token, { secret: config.jwtSecret });
    } catch {
      return next(unauthorized('Your session has expired. Sign in again.'));
    }
    const [session, user] = await Promise.all([activeSession(claims.sessionId), User.findById(claims.userId)]);
    if (!session || !user || String(session.userId) !== String(user._id)) return next(unauthorized('Your session has ended. Sign in again.'));
    if (user.status !== 'active') return next(forbidden('This account is suspended.'));
    req.user = { id: user.id, role: user.role, doc: user, sessionId: String(session._id) };
    return next();
  };
}

/** Server-side role check. Hiding buttons in the UI is never the protection. */
export const requireRole = (role) => (req, _res, next) => (req.user?.role === role ? next() : next(forbidden()));
