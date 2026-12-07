import { Router } from 'express';
import { FamilyActivity, FamilyMember, Playlist, MAX_PLAYLIST_TRACKS } from '../models/index.js';
import { ensureTracks, snapshotsFor } from '../services/catalogue.js';
import { validate } from '../middleware/validate.js';
import { playlists as schemas } from '../validators/schemas.js';
import { badRequest, forbidden, notFound, ok } from '../utils/errors.js';
import { randomToken } from '../utils/crypto.js';

/** What the requesting user may do with a playlist. All checks happen here, on the server. */
async function access(playlist, user) {
  if (!user) return { read: playlist.visibility === 'public', edit: false, owner: false };
  if (String(playlist.ownerId) === user.id) return { read: true, edit: true, owner: true };
  if (playlist.familyId && playlist.visibility !== 'private') {
    const member = await FamilyMember.findOne({ familyId: playlist.familyId, userId: user.id }).lean();
    if (member) return { read: true, edit: playlist.collaborative || member.role !== 'member', owner: false, familyRole: member.role };
  }
  return { read: playlist.visibility === 'public', edit: false, owner: false };
}

const view = (p, a) => ({
  id: String(p._id),
  title: p.title,
  description: p.description,
  visibility: p.visibility,
  collaborative: p.collaborative,
  shareId: a?.owner ? p.shareId : undefined,
  artworkSeed: p.artworkSeed,
  trackIds: p.trackIds,
  ownerId: String(p.ownerId),
  familyId: p.familyId ? String(p.familyId) : null,
  updatedAt: p.updatedAt,
  createdAt: p.createdAt,
  canEdit: Boolean(a?.edit),
  isOwner: Boolean(a?.owner),
});

export function playlistRoutes({ authenticate, authenticateOptional }) {
  const router = Router();

  async function load(req, need) {
    const p = await Playlist.findById(req.params.id);
    if (!p) throw notFound('Playlist not found.');
    const a = await access(p, req.user);
    if (!a.read) throw notFound('Playlist not found.'); // do not reveal private playlists exist
    if (need === 'edit' && !a.edit) throw forbidden('You can view this playlist but not change it.');
    if (need === 'owner' && !a.owner) throw forbidden('Only the playlist owner can do that.');
    return { p, a };
  }

  async function familyLog(p, req, text) {
    if (p.familyId && p.visibility === 'family') await FamilyActivity.create({ familyId: p.familyId, actorId: req.user.id, type: 'playlist', text: `${req.user.doc.displayName} ${text} “${p.title}”` });
  }

  /** Public, read-only share link. */
  router.get('/shared/:shareId', validate({ params: schemas.shareId }), async (req, res) => {
    const p = await Playlist.findOne({ shareId: req.params.shareId, visibility: 'public' }).lean();
    if (!p) throw notFound('This shared playlist is no longer available.');
    return ok(res, { ...view(p, null), tracks: await snapshotsFor(p.trackIds) });
  });

  router.get('/', authenticate, async (req, res) => {
    const membership = await FamilyMember.findOne({ userId: req.user.id }).lean();
    const filter = membership ? { $or: [{ ownerId: req.user.id }, { familyId: membership.familyId, visibility: { $in: ['family', 'public'] } }] } : { ownerId: req.user.id };
    const list = await Playlist.find(filter).sort({ updatedAt: -1 }).limit(200).lean();
    const out = await Promise.all(list.map(async (p) => view(p, await access(p, req.user))));
    return ok(res, { items: out, tracks: await snapshotsFor(list.flatMap((p) => p.trackIds)) });
  });

  router.post('/', authenticate, validate({ body: schemas.create }), async (req, res) => {
    const { tracks, ...body } = req.body;
    await ensureTracks(body.trackIds, tracks);
    const familyId = body.visibility === 'family' ? (await FamilyMember.findOne({ userId: req.user.id }).lean())?.familyId : null;
    if (body.visibility === 'family' && !familyId) throw badRequest('no_family', 'Join or create a family group to share a playlist with it.');
    const p = await Playlist.create({ ...body, ownerId: req.user.id, familyId, shareId: body.visibility === 'public' ? randomToken(18) : null });
    await familyLog(p, req, 'shared a new playlist');
    return ok(res, view(p, { edit: true, owner: true }), 201);
  });

  router.get('/:id', authenticateOptional, validate({ params: schemas.id }), async (req, res) => {
    const { p, a } = await load(req, 'read');
    return ok(res, { ...view(p, a), tracks: await snapshotsFor(p.trackIds) });
  });

  router.patch('/:id', authenticate, validate({ params: schemas.id, body: schemas.update }), async (req, res) => {
    const { p, a } = await load(req, 'owner');
    Object.assign(p, req.body);
    if (req.body.visibility === 'family') {
      const m = await FamilyMember.findOne({ userId: req.user.id }).lean();
      if (!m) throw badRequest('no_family', 'Join or create a family group to share a playlist with it.');
      p.familyId = m.familyId;
    }
    if (req.body.visibility === 'public' && !p.shareId) p.shareId = randomToken(18);
    if (req.body.visibility && req.body.visibility !== 'public') p.shareId = null;
    await p.save();
    return ok(res, view(p, a));
  });

  router.delete('/:id', authenticate, validate({ params: schemas.id }), async (req, res) => {
    const { p } = await load(req, 'owner');
    await p.deleteOne();
    return ok(res, { deleted: true });
  });

  router.post('/:id/tracks', authenticate, validate({ params: schemas.id, body: schemas.addTracks }), async (req, res) => {
    const { p, a } = await load(req, 'edit');
    await ensureTracks(req.body.trackIds, req.body.tracks);
    const additions = req.body.trackIds.filter((id) => !p.trackIds.includes(id));
    if (p.trackIds.length + additions.length > MAX_PLAYLIST_TRACKS) throw badRequest('playlist_full', `A playlist can hold up to ${MAX_PLAYLIST_TRACKS} songs.`);
    const at = Math.min(req.body.position ?? p.trackIds.length, p.trackIds.length);
    p.trackIds.splice(at, 0, ...additions);
    await p.save();
    if (additions.length) await familyLog(p, req, `added ${additions.length} song${additions.length > 1 ? 's' : ''} to`);
    return ok(res, view(p, a));
  });

  /** Reorder (or bulk edit): the new list must contain only songs already in the playlist. */
  router.put('/:id/tracks', authenticate, validate({ params: schemas.id, body: schemas.setTracks }), async (req, res) => {
    const { p, a } = await load(req, 'edit');
    const current = new Set(p.trackIds);
    if (req.body.trackIds.some((id) => !current.has(id)) || new Set(req.body.trackIds).size !== req.body.trackIds.length) {
      throw badRequest('invalid_order', 'The new order must use songs already in the playlist, once each.');
    }
    p.trackIds = req.body.trackIds;
    await p.save();
    return ok(res, view(p, a));
  });

  router.delete('/:id/tracks/:index', authenticate, validate({ params: schemas.removeTrack }), async (req, res) => {
    const { p, a } = await load(req, 'edit');
    if (req.params.index >= p.trackIds.length) throw notFound('That song is not in the playlist.');
    p.trackIds.splice(req.params.index, 1);
    await p.save();
    return ok(res, view(p, a));
  });

  router.post('/:id/duplicate', authenticate, validate({ params: schemas.id }), async (req, res) => {
    const { p } = await load(req, 'read');
    const copy = await Playlist.create({ ownerId: req.user.id, title: `${p.title} (copy)`.slice(0, 80), description: p.description, trackIds: p.trackIds, artworkSeed: p.artworkSeed });
    return ok(res, view(copy, { edit: true, owner: true }), 201);
  });

  return router;
}
