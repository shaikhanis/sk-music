import { badRequest } from '../utils/errors.js';

function hasDangerousKey(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') return true;
    if (hasDangerousKey(value[key], depth + 1)) return true;
  }
  return false;
}

/** Defence in depth against NoSQL operator injection and prototype pollution. */
export function rejectOperatorKeys(req, _res, next) {
  if (hasDangerousKey(req.body) || hasDangerousKey(req.query)) return next(badRequest('invalid_input', 'The request contains field names that are not allowed.'));
  return next();
}

/**
 * CSRF guard for cookie-authenticated endpoints (refresh, logout): the request must come from
 * an allowed origin. Other endpoints use a bearer token, which browsers never send by themselves.
 */
export function requireTrustedOrigin(config) {
  return (req, _res, next) => {
    const origin = req.get('origin');
    if (!origin) return next(); // same-origin navigations and non-browser clients
    const self = `${req.protocol}://${req.get('host')}`;
    if (origin === self || config.origins.includes(origin)) return next();
    return next(badRequest('untrusted_origin', 'This request came from a site that is not allowed.'));
  };
}
