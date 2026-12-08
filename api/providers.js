import { ok, rejectRequest } from './_lib/http.js';

/**
 * GET /api/providers — which streaming providers this deployment can use.
 * Reports only whether a credential is present, never its value.
 */
export default function handler(req, res) {
  if (rejectRequest(req, res)) return;
  return ok(res, {
    // official: keyless lookup of official uploads (Wikidata + oEmbed), always available.
    youtube: { search: Boolean(process.env.YOUTUBE_API_KEY), official: true, embed: true, links: true },
    jamendo: { search: Boolean(process.env.JAMENDO_CLIENT_ID) },
  });
}
