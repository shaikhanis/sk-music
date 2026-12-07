import { Router } from 'express';
import { Family, FamilyActivity, FamilyMember, Invitation, MAX_FAMILY_MEMBERS, Playlist, User } from '../models/index.js';
import { audit } from '../services/audit.js';
import { notify } from '../services/notify.js';
import { validate } from '../middleware/validate.js';
import { family as schemas } from '../validators/schemas.js';
import { badRequest, conflict, forbidden, notFound, ok } from '../utils/errors.js';
import { inviteCode, sha256 } from '../utils/crypto.js';
import { maskEmail } from '../utils/privacy.js';

const INVITE_TTL_MS = 7 * 86_400_000;
const RANK = { owner: 3, admin: 2, member: 1 };

export function familyRoutes({ authenticate }) {
  const router = Router();
  router.use(authenticate);

  const myMembership = (userId) => FamilyMember.findOne({ userId }).lean();
  async function requireMember(req, minRole = 'member') {
    const m = await myMembership(req.user.id);
    if (!m) throw notFound('You are not in a family group.');
    if (RANK[m.role] < RANK[minRole]) throw forbidden(`Only a family ${minRole} can do that.`);
    return m;
  }
  const log = (familyId, req, type, text) => FamilyActivity.create({ familyId, actorId: req.user.id, type, text });

  async function familyView(m, viewerId) {
    const [family, members, activity, playlists, invitations] = await Promise.all([
      Family.findById(m.familyId).lean(),
      FamilyMember.find({ familyId: m.familyId }).lean(),
      FamilyActivity.find({ familyId: m.familyId }).sort({ at: -1 }).limit(30).lean(),
      Playlist.find({ familyId: m.familyId, visibility: { $in: ['family', 'public'] } }, { title: 1, trackIds: 1, ownerId: 1, collaborative: 1, updatedAt: 1 }).sort({ updatedAt: -1 }).lean(),
      RANK[m.role] >= RANK.admin ? Invitation.find({ familyId: m.familyId, status: 'pending', expiresAt: { $gt: new Date() } }).lean() : [],
    ]);
    const users = await User.find({ _id: { $in: members.map((x) => x.userId) } }, { displayName: 1 }).lean();
    const name = new Map(users.map((u) => [String(u._id), u.displayName]));
    return {
      id: String(family._id),
      name: family.name,
      myRole: m.role,
      members: members.map((x) => ({ userId: String(x.userId), displayName: name.get(String(x.userId)) ?? 'Member', role: x.role, joinedAt: x.createdAt, isMe: String(x.userId) === String(viewerId) })),
      playlists: playlists.map((p) => ({ id: String(p._id), title: p.title, songs: p.trackIds.length, collaborative: p.collaborative, ownerName: name.get(String(p.ownerId)) ?? 'Member', updatedAt: p.updatedAt })),
      activity: activity.map((a) => ({ type: a.type, text: a.text, at: a.at })),
      invitations: invitations.map((i) => ({ id: String(i._id), email: i.email ? maskEmail(i.email) : null, role: i.role, expiresAt: i.expiresAt })),
    };
  }

  router.get('/', async (req, res) => {
    const m = await myMembership(req.user.id);
    return ok(res, m ? await familyView(m, req.user.id) : null);
  });

  router.post('/', validate({ body: schemas.create }), async (req, res) => {
    if (await myMembership(req.user.id)) throw conflict('already_in_family', 'You are already in a family group. Leave it first.');
    const family = await Family.create({ name: req.body.name, ownerId: req.user.id });
    try {
      await FamilyMember.create({ familyId: family._id, userId: req.user.id, role: 'owner' });
    } catch (err) {
      await family.deleteOne();
      throw err;
    }
    await log(family._id, req, 'family', `${req.user.doc.displayName} created the family group`);
    await audit(req, 'family.created', { targetType: 'family', targetId: family._id });
    return ok(res, await familyView({ familyId: family._id, role: 'owner' }, req.user.id), 201);
  });

  router.patch('/', validate({ body: schemas.rename }), async (req, res) => {
    const m = await requireMember(req, 'owner');
    await Family.updateOne({ _id: m.familyId }, { name: req.body.name });
    return ok(res, await familyView(m, req.user.id));
  });

  /** Creates an invitation. The code is shown once; only its hash is stored. */
  router.post('/invitations', validate({ body: schemas.invite }), async (req, res) => {
    const m = await requireMember(req, 'admin');
    if (req.body.role === 'admin' && m.role !== 'owner') throw forbidden('Only the owner can invite admins.');
    if ((await FamilyMember.countDocuments({ familyId: m.familyId })) >= MAX_FAMILY_MEMBERS) throw badRequest('family_full', `A family group can have up to ${MAX_FAMILY_MEMBERS} members.`);
    const code = inviteCode();
    const invitation = await Invitation.create({ familyId: m.familyId, invitedBy: req.user.id, email: req.body.email ?? null, codeHash: sha256(code), role: req.body.role, expiresAt: new Date(Date.now() + INVITE_TTL_MS) });
    if (req.body.email) {
      const invitee = await User.findOne({ email: req.body.email }, { _id: 1 }).lean();
      const family = await Family.findById(m.familyId, { name: 1 }).lean();
      if (invitee) await notify([invitee._id], { type: 'family_invite', title: `${req.user.doc.displayName} invited you to “${family.name}”`, body: 'Accept to share playlists and recommendations with your family.', link: '/notifications', data: { invitationId: String(invitation._id) } });
    }
    await log(m.familyId, req, 'invite', `${req.user.doc.displayName} created an invitation`);
    await audit(req, 'family.invited', { targetType: 'invitation', targetId: invitation._id });
    return ok(res, { id: String(invitation._id), code, expiresAt: invitation.expiresAt, email: req.body.email ? maskEmail(req.body.email) : null }, 201);
  });

  router.delete('/invitations/:id', validate({ params: schemas.invitationId }), async (req, res) => {
    const m = await requireMember(req, 'admin');
    const { modifiedCount } = await Invitation.updateOne({ _id: req.params.id, familyId: m.familyId, status: 'pending' }, { status: 'revoked' });
    if (!modifiedCount) throw notFound('Invitation not found.');
    return ok(res, { revoked: true });
  });

  /** Invitations addressed to my email address. */
  router.get('/invitations/mine', async (req, res) => {
    const list = await Invitation.find({ email: req.user.doc.email, status: 'pending', expiresAt: { $gt: new Date() } }).lean();
    const families = await Family.find({ _id: { $in: list.map((i) => i.familyId) } }, { name: 1 }).lean();
    const name = new Map(families.map((f) => [String(f._id), f.name]));
    return ok(res, list.map((i) => ({ id: String(i._id), familyName: name.get(String(i.familyId)) ?? 'Family', role: i.role, expiresAt: i.expiresAt })));
  });

  async function join(req, invitation) {
    if (await myMembership(req.user.id)) throw conflict('already_in_family', 'You are already in a family group. Leave it first.');
    if ((await FamilyMember.countDocuments({ familyId: invitation.familyId })) >= MAX_FAMILY_MEMBERS) throw badRequest('family_full', 'This family group is full.');
    const claimed = await Invitation.findOneAndUpdate({ _id: invitation._id, status: 'pending' }, { status: 'accepted' });
    if (!claimed) throw badRequest('invalid_invitation', 'This invitation is no longer valid.');
    await FamilyMember.create({ familyId: invitation.familyId, userId: req.user.id, role: invitation.role });
    await log(invitation.familyId, req, 'join', `${req.user.doc.displayName} joined the family`);
    const others = await FamilyMember.find({ familyId: invitation.familyId, userId: { $ne: req.user.id } }, { userId: 1 }).lean();
    await notify(others.map((o) => o.userId), { type: 'family_join', title: `${req.user.doc.displayName} joined your family group`, link: '/family' });
    await audit(req, 'family.joined', { targetType: 'family', targetId: invitation.familyId });
    return familyView({ familyId: invitation.familyId, role: invitation.role }, req.user.id);
  }

  router.post('/join', validate({ body: schemas.join }), async (req, res) => {
    const invitation = await Invitation.findOne({ codeHash: sha256(req.body.code), status: 'pending', expiresAt: { $gt: new Date() } }).lean();
    if (!invitation || (invitation.email && invitation.email !== req.user.doc.email)) throw badRequest('invalid_invitation', 'This code is not valid or has expired.');
    return ok(res, await join(req, invitation));
  });

  router.post('/invitations/:id/accept', validate({ params: schemas.invitationId }), async (req, res) => {
    const invitation = await Invitation.findOne({ _id: req.params.id, email: req.user.doc.email, status: 'pending', expiresAt: { $gt: new Date() } }).lean();
    if (!invitation) throw notFound('Invitation not found.');
    return ok(res, await join(req, invitation));
  });

  router.post('/invitations/:id/decline', validate({ params: schemas.invitationId }), async (req, res) => {
    const { modifiedCount } = await Invitation.updateOne({ _id: req.params.id, email: req.user.doc.email, status: 'pending' }, { status: 'declined' });
    if (!modifiedCount) throw notFound('Invitation not found.');
    return ok(res, { declined: true });
  });

  router.patch('/members/:userId', validate({ params: schemas.memberId, body: schemas.setRole }), async (req, res) => {
    const m = await requireMember(req, 'owner');
    if (req.params.userId === req.user.id) throw badRequest('invalid_target', 'You cannot change your own role.');
    const { modifiedCount } = await FamilyMember.updateOne({ familyId: m.familyId, userId: req.params.userId, role: { $ne: 'owner' } }, { role: req.body.role });
    if (!modifiedCount) throw notFound('Member not found.');
    await audit(req, 'family.role_changed', { targetType: 'user', targetId: req.params.userId, meta: { role: req.body.role } });
    return ok(res, await familyView(m, req.user.id));
  });

  /** Owner/admin removes someone, or any member removes themselves (leave). */
  router.delete('/members/:userId', validate({ params: schemas.memberId }), async (req, res) => {
    const m = await requireMember(req);
    const self = req.params.userId === req.user.id;
    const target = await FamilyMember.findOne({ familyId: m.familyId, userId: req.params.userId }).lean();
    if (!target) throw notFound('Member not found.');
    if (target.role === 'owner') throw badRequest('owner_cannot_leave', self ? 'The owner cannot leave. Delete the family group instead.' : 'The owner cannot be removed.');
    if (!self && RANK[m.role] <= RANK[target.role]) throw forbidden('You can only remove members with a lower role.');
    await FamilyMember.deleteOne({ _id: target._id });
    await Playlist.updateMany({ ownerId: req.params.userId, familyId: m.familyId }, { $set: { familyId: null, visibility: 'private' } });
    await log(m.familyId, req, 'leave', self ? `${req.user.doc.displayName} left the family` : `${req.user.doc.displayName} removed a member`);
    await audit(req, self ? 'family.left' : 'family.member_removed', { targetType: 'user', targetId: req.params.userId });
    return ok(res, { removed: true });
  });

  router.delete('/', async (req, res) => {
    const m = await requireMember(req, 'owner');
    await Promise.all([
      FamilyMember.deleteMany({ familyId: m.familyId }),
      Invitation.deleteMany({ familyId: m.familyId }),
      FamilyActivity.deleteMany({ familyId: m.familyId }),
      Playlist.updateMany({ familyId: m.familyId }, { $set: { familyId: null, visibility: 'private', collaborative: false } }),
      Family.deleteOne({ _id: m.familyId }),
    ]);
    await audit(req, 'family.deleted', { targetType: 'family', targetId: m.familyId });
    return ok(res, { deleted: true });
  });

  return router;
}
