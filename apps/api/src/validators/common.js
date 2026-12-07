import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f0-9]{24}$/, 'Invalid id.');
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));
export const password = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9\W_]/.test(p), 'Mix letters with numbers or symbols.');
export const displayName = z.string().trim().min(1, 'Enter a name.').max(60);

/** Catalogue ids ("lag-ja-gale") or provider ids ("youtube:dQw4w9WgXcQ", "jamendo:123"). */
export const TRACK_ID = /^(?:[a-z0-9][a-z0-9-]{0,63}|(?:youtube|jamendo):[A-Za-z0-9_-]{1,40})$/;
export const trackId = z.string().regex(TRACK_ID, 'Invalid track id.');
export const catalogueId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'Invalid id.');

export const pagination = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.iso.datetime().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

/** A provider track snapshot; full contract validation happens in services/catalogue.js. */
export const trackSnapshot = z.object({ id: trackId }).passthrough();
