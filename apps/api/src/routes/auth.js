import { Router } from 'express';
import { PasswordReset, Session, User } from '../models/index.js';
import { audit } from '../services/audit.js';
import { burnTime, hashPassword, verifyPassword } from '../services/passwords.js';
import { createSession, revokeSession, rotateSession } from '../services/sessions.js';
import { signAccessToken } from '../services/tokens.js';
import { validate } from '../middleware/validate.js';
import { requireTrustedOrigin } from '../middleware/security.js';
import { auth as schemas } from '../validators/schemas.js';
import { objectId } from '../validators/common.js';
import { ApiError, conflict, notFound, ok, unauthorized, unavailable } from '../utils/errors.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { z } from 'zod';

export const REFRESH_COOKIE = 'sk_rt';
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;
const RESET_TTL_MS = 30 * 60_000;

export function authRoutes({ config, limiters, email, authenticate }) {
  const router = Router();
  const trustedOrigin = requireTrustedOrigin(config);

  const requireAuthConfig = (_req, _res, next) => (config.jwtSecret ? next() : next(unavailable('auth_not_configured', 'Accounts are not configured on this server.')));

  function setRefreshCookie(req, res, token) {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: config.production || req.secure,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: config.refreshTtlMs,
    });
  }
  const clearRefreshCookie = (res) => res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });

  async function issue(req, res, user, status = 200) {
    const { session, token } = await createSession(user._id, { userAgent: req.get('user-agent'), ttlMs: config.refreshTtlMs });
    setRefreshCookie(req, res, token);
    const accessToken = await signAccessToken({ userId: user.id, sessionId: session.id, role: user.role }, { secret: config.jwtSecret, ttlSeconds: config.accessTtl });
    return ok(res, { user: user.toPublic(), accessToken, expiresIn: config.accessTtl }, status);
  }

  router.post('/register', limiters.auth, requireAuthConfig, validate({ body: schemas.register }), async (req, res) => {
    const { email: address, password, displayName } = req.body;
    if (password.toLowerCase().includes(address.split('@')[0]) && address.split('@')[0].length >= 4) {
      throw new ApiError(400, 'weak_password', 'Your password must not contain your email name.');
    }
    if (await User.exists({ email: address })) throw conflict('email_in_use', 'An account with this email already exists. Sign in instead.');
    const user = await User.create({ email: address, displayName, passwordHash: await hashPassword(password), role: config.adminEmails.includes(address) ? 'admin' : 'user' });
    await audit(req, 'auth.register', { actorId: user._id, targetType: 'user', targetId: user._id });
    return issue(req, res, user, 201);
  });

  router.post('/login', limiters.auth, requireAuthConfig, validate({ body: schemas.login }), async (req, res) => {
    const { email: address, password } = req.body;
    const user = await User.findOne({ email: address }).select('+passwordHash +failedLogins +lockedUntil');
    if (!user) {
      await burnTime(password);
      throw unauthorized('Email or password is incorrect.');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ApiError(429, 'account_locked', 'Too many sign-in attempts. Try again in 15 minutes, or reset your password.');
    }
    if (!(await verifyPassword(user.passwordHash, password))) {
      const failed = (user.failedLogins ?? 0) + 1;
      await User.updateOne({ _id: user._id }, failed >= MAX_FAILED ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failedLogins: failed });
      await audit(req, failed >= MAX_FAILED ? 'auth.locked' : 'auth.login_failed', { actorId: null, targetType: 'user', targetId: user._id });
      throw unauthorized('Email or password is incorrect.');
    }
    if (user.status !== 'active') throw new ApiError(403, 'account_suspended', 'This account is suspended. Contact the SK team.');
    await User.updateOne({ _id: user._id }, { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });
    await audit(req, 'auth.login', { actorId: user._id, targetType: 'user', targetId: user._id });
    return issue(req, res, user);
  });

  router.post('/refresh', trustedOrigin, requireAuthConfig, async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE];
    // No cookie is the normal state for a guest, not an error.
    if (!token) return ok(res, { user: null, accessToken: null });
    const result = await rotateSession(token, { ttlMs: config.refreshTtlMs });
    if (!result || result.reused) {
      clearRefreshCookie(res);
      if (result?.reused) await audit(req, 'auth.refresh_reuse_detected', { actorId: result.session.userId, targetType: 'session', targetId: result.session._id });
      throw unauthorized('Your session has ended. Sign in again.');
    }
    const user = await User.findById(result.session.userId);
    if (!user || user.status !== 'active') {
      await revokeSession({ _id: result.session._id }, 'user_inactive');
      clearRefreshCookie(res);
      throw unauthorized('Your session has ended. Sign in again.');
    }
    setRefreshCookie(req, res, result.token);
    const accessToken = await signAccessToken({ userId: user.id, sessionId: result.session.id, role: user.role }, { secret: config.jwtSecret, ttlSeconds: config.accessTtl });
    return ok(res, { user: user.toPublic(), accessToken, expiresIn: config.accessTtl });
  });

  router.post('/logout', trustedOrigin, async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (token) await Session.updateOne({ tokenHash: sha256(String(token)), revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'logout' } });
    clearRefreshCookie(res);
    return ok(res, { signedOut: true });
  });

  router.post('/forgot-password', limiters.passwordReset, validate({ body: schemas.forgot }), async (req, res) => {
    const user = await User.findOne({ email: req.body.email });
    if (user && user.status === 'active') {
      const token = randomToken();
      await PasswordReset.create({ userId: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) });
      // The link's origin comes from configuration only, never from the request's Host header
      // (which an attacker controls), so a reset link cannot be pointed at another site.
      const base = config.publicAppUrl ?? config.origins[0] ?? (config.production ? null : `${req.protocol}://${req.get('host')}`);
      if (base) {
        await email
          .send({
            to: user.email,
            subject: 'Reset your SK Music Universe password',
            text: `Hi ${user.displayName},\n\nUse this link within 30 minutes to choose a new password:\n${base.replace(/\/$/, '')}/reset-password?token=${token}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n\n— SK Music Universe`,
          })
          .catch(() => req.log?.warn?.('[email] reset email could not be sent'));
      } else {
        req.log?.warn?.('[email] PUBLIC_APP_URL is not set: reset email not sent');
      }
      await audit(req, 'auth.password_reset_requested', { actorId: null, targetType: 'user', targetId: user._id });
    } else {
      await burnTime('x'.repeat(12));
    }
    // Same answer whether or not the account exists (no account enumeration).
    return ok(res, { message: 'If an account exists for that email, a reset link is on its way.', emailConfigured: email.configured }, 202);
  });

  router.post('/reset-password', limiters.passwordReset, validate({ body: schemas.reset }), async (req, res) => {
    const reset = await PasswordReset.findOneAndUpdate({ tokenHash: sha256(req.body.token), usedAt: null, expiresAt: { $gt: new Date() } }, { $set: { usedAt: new Date() } });
    if (!reset) throw new ApiError(400, 'invalid_reset_token', 'This reset link is invalid or has expired. Ask for a new one.');
    await User.updateOne({ _id: reset.userId }, { passwordHash: await hashPassword(req.body.password), passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null });
    await revokeSession({ userId: reset.userId }, 'password_reset');
    await PasswordReset.updateMany({ userId: reset.userId, usedAt: null }, { $set: { usedAt: new Date() } });
    await audit(req, 'auth.password_reset', { actorId: reset.userId, targetType: 'user', targetId: reset.userId });
    return ok(res, { message: 'Password changed. Sign in with your new password.' });
  });

  // ----- Devices / sessions -----
  router.get('/sessions', authenticate, async (req, res) => {
    const sessions = await Session.find({ userId: req.user.id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).lean();
    return ok(res, sessions.map((s) => ({ id: String(s._id), device: s.device, createdAt: s.createdAt, lastUsedAt: s.lastUsedAt, current: String(s._id) === req.user.sessionId })));
  });

  router.delete('/sessions/:id', authenticate, validate({ params: z.object({ id: objectId }) }), async (req, res) => {
    const { modifiedCount } = await revokeSession({ _id: req.params.id, userId: req.user.id }, 'revoked_by_user');
    if (!modifiedCount) throw notFound('That device is not signed in.');
    await audit(req, 'auth.session_revoked', { targetType: 'session', targetId: req.params.id });
    return ok(res, { revoked: true });
  });

  router.delete('/sessions', authenticate, async (req, res) => {
    const { modifiedCount } = await revokeSession({ userId: req.user.id, _id: { $ne: req.user.sessionId } }, 'revoked_others');
    await audit(req, 'auth.sessions_revoked_others', { meta: { count: modifiedCount } });
    return ok(res, { revoked: modifiedCount });
  });

  return router;
}
