import { ok, rejectRequest } from './_lib/http.js';

/**
 * GET /api/providers — which streaming providers this deployment can use.
 * Reports only whether a credential is present, never its value.
 */
export default function handler(req, res) {
  if (rejectRequest(req, res)) return;
  return ok(res, {
    youtube: { search: Boolean(process.env.YOUTUBE_API_KEY), embed: true, links: true },
    jamendo: { search: Boolean(process.env.JAMENDO_CLIENT_ID) },
  });
}
