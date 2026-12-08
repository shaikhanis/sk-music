import { z } from 'zod';
import { catalogueId, displayName, email, objectId, password, trackId, trackSnapshot } from './common.js';

export const auth = {
  register: z.object({ email, password, displayName }).strict(),
  login: z.object({ email, password: z.string().min(1).max(128) }).strict(),
  forgot: z.object({ email }).strict(),
  reset: z.object({ token: z.string().min(20).max(200), password }).strict(),
};

export const settings = z
  .object({
    theme: z.enum(['dark', 'light', 'system']),
    motion: z.enum(['system', 'reduce']),
    allowYouTube: z.boolean(),
    rememberHistory: z.boolean(),
    personalised: z.boolean(),
    rememberSearches: z.boolean(),
    volume: z.number().min(0).max(1),
    autoplay: z.boolean(),
    smartContinue: z.boolean(),
    voiceLanguage: z.enum(['en-IN', 'hi-IN']),
    preferredLanguages: z.array(z.string().regex(/^[a-z-]{2,20}$/)).max(12),
    favouriteGenres: z.array(z.string().regex(/^[a-z-]{2,20}$/)).max(12),
  })
  .partial()
  .strict();

export const users = {
  update: z.object({ displayName: displayName.optional(), settings: settings.optional() }).strict(),
  changePassword: z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }).strict(),
  remove: z.object({ password: z.string().min(1).max(128), confirm: z.literal('DELETE') }).strict(),
};

export const library = {
  params: z.object({ kind: z.enum(['track', 'album', 'artist', 'movie']), id: z.string().min(1).max(64) }),
  add: z.object({ track: trackSnapshot.optional() }).strict(),
  import: z
    .object({
      likedTrackIds: z.array(trackId).max(2000).default([]),
      savedAlbumIds: z.array(catalogueId).max(500).default([]),
      followedArtistIds: z.array(catalogueId).max(500).default([]),
      savedMovieIds: z.array(catalogueId).max(500).default([]),
      history: z.array(z.object({ trackId, at: z.iso.datetime() })).max(500).default([]),
      playlists: z
        .array(z.object({ title: z.string().trim().min(1).max(80), description: z.string().trim().max(300).default(''), trackIds: z.array(trackId).max(1000) }))
        .max(100)
        .default([]),
      tracks: z.array(trackSnapshot).max(500).default([]),
    })
    .strict(),
};

export const history = {
  add: z.object({ trackId, provider: z.enum(['youtube', 'jamendo', 'upload']).nullable().optional(), track: trackSnapshot.optional() }).strict(),
  search: z.object({ query: z.string().trim().min(1).max(120) }).strict(),
};

const visibility = z.enum(['private', 'family', 'public']);
export const playlists = {
  id: z.object({ id: objectId }),
  create: z
    .object({ title: z.string().trim().min(1).max(80), description: z.string().trim().max(300).default(''), visibility: visibility.default('private'), collaborative: z.boolean().default(false), trackIds: z.array(trackId).max(1000).default([]), tracks: z.array(trackSnapshot).max(200).default([]) })
    .strict(),
  update: z.object({ title: z.string().trim().min(1).max(80), description: z.string().trim().max(300), visibility, collaborative: z.boolean(), artworkSeed: z.string().max(64).nullable() }).partial().strict(),
  addTracks: z.object({ trackIds: z.array(trackId).min(1).max(200), position: z.number().int().min(0).optional(), tracks: z.array(trackSnapshot).max(200).default([]) }).strict(),
  setTracks: z.object({ trackIds: z.array(trackId).max(1000) }).strict(),
  removeTrack: z.object({ id: objectId, index: z.coerce.number().int().min(0).max(999) }),
  shareId: z.object({ shareId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) }),
};

export const family = {
  create: z.object({ name: z.string().trim().min(1).max(60) }).strict(),
  invite: z.object({ email: email.optional(), role: z.enum(['admin', 'member']).default('member') }).strict(),
  join: z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/, 'Enter the 11-character code, e.g. ABCDE-FGH23.') }).strict(),
  invitationId: z.object({ id: objectId }),
  memberId: z.object({ userId: objectId }),
  setRole: z.object({ role: z.enum(['admin', 'member']) }).strict(),
  rename: z.object({ name: z.string().trim().min(1).max(60) }).strict(),
};

export const admin = {
  users: z.object({ q: z.string().trim().max(60).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) }),
  updateUser: z.object({ role: z.enum(['user', 'admin']), status: z.enum(['active', 'suspended']) }).partial().strict(),
  review: z.object({ status: z.enum(['approved', 'rejected']) }).strict(),
  audit: z.object({ action: z.string().max(60).optional(), page: z.coerce.number().int().min(1).max(10_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(50) }),
};

export const ai = {
  interpret: z.object({ text: z.string().trim().min(1).max(300), language: z.enum(['en', 'hi', 'hinglish', 'auto']).default('auto'), context: z.object({ currentTrackId: trackId.nullable().optional(), lastIntent: z.string().max(40).nullable().optional() }).strict().optional() }).strict(),
};
