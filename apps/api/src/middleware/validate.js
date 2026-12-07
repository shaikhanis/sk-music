import { badRequest } from '../utils/errors.js';

/** Validates and replaces req.body / req.query / req.params with the parsed (typed, trimmed) values. */
export const validate = (schemas) => (req, _res, next) => {
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.slice(0, 10).map((i) => ({ field: i.path.join('.') || part, message: i.message }));
      return next(badRequest('validation_failed', 'Some fields are not valid.', details));
    }
    // Express 5 exposes req.query as a getter; store parsed values separately and on body/params.
    if (part === 'query') req.validQuery = result.data;
    else req[part] = result.data;
  }
  return next();
};
