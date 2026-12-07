import crypto from 'node:crypto';

/** Request id + one structured log line per request (no query strings, bodies or tokens). */
export function requestContext({ log = console, quiet = false } = {}) {
  return (req, res, next) => {
    req.id = crypto.randomUUID();
    req.log = log;
    res.setHeader('X-Request-Id', req.id);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      if (quiet) return;
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      log.info(JSON.stringify({ t: new Date().toISOString(), id: req.id, method: req.method, path: req.baseUrl + (req.route?.path ?? req.path), status: res.statusCode, ms: Math.round(ms) }));
    });
    next();
  };
}
