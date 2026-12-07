import { rateLimit } from 'express-rate-limit';

const handler = (req, res) => res.status(429).json({ ok: false, error: { code: 'rate_limited', message: 'Too many requests. Please wait a moment and try again.' } });

/**
 * Per-instance limits (in memory). On serverless hosting each instance counts separately, so
 * account-level lockout (failed logins stored in the database) is the primary brute-force control.
 */
export function createLimiters({ disabled = false } = {}) {
  const make = (windowMs, limit) => (disabled ? (_req, _res, next) => next() : rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, handler }));
  return {
    general: make(60_000, 240),
    auth: make(15 * 60_000, 30),
    passwordReset: make(60 * 60_000, 8),
    ai: make(60_000, 20),
  };
}
