import { ApiError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ ok: false, error: { code: 'not_found', message: 'Unknown API route.' } });
}

/** Consistent error responses. Internal details (stack traces, driver messages) never reach the client. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ ok: false, error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ ok: false, error: { code: 'payload_too_large', message: 'The request is too large.' } });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: { code: 'invalid_json', message: 'The request body is not valid JSON.' } });
  if (err?.code === 11000) return res.status(409).json({ ok: false, error: { code: 'duplicate', message: 'That already exists.' } });
  if (err?.name === 'ValidationError') return res.status(400).json({ ok: false, error: { code: 'validation_failed', message: 'Some fields are not valid.' } });
  if (err?.name === 'MongooseServerSelectionError' || err?.name === 'MongoNetworkError') {
    return res.status(503).json({ ok: false, error: { code: 'database_unavailable', message: 'The database is not reachable. Try again shortly.' } });
  }
  req.log?.error?.(`[api] ${req.id} unhandled ${err?.name ?? 'Error'}: ${err?.message ?? ''}`.slice(0, 300));
  return res.status(500).json({ ok: false, error: { code: 'internal_error', message: 'Something went wrong.', requestId: req.id } });
}
