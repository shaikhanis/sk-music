import { Router } from 'express';
import { AuditLog, Family, FamilyActivity, FamilyMember, Invitation, LibraryItem, ListeningHistory, Notification, PasswordReset, Playlist, SearchHistory, Session, User } from '../models/index.js';
import { audit } from '../services/audit.js';
import { hashPassword, verifyPassword } from '../services/passwords.js';
import { revokeSession } from '../services/sessions.js';
import { validate } from '../middleware/validate.js';
import { users as schemas } from '../validators/schemas.js';
import { ApiError, ok } from '../utils/errors.js';

/** Deletes a user and everything that belongs only to them. Families they own are dissolved. */
export async function deleteUserData(userId) {
  const owned = await Family.find({ ownerId: userId }, { _id: 1 }).lean();
  const ownedIds = owned.map((f) => f._id);
  await Promise.all([
    LibraryItem.deleteMany({ userId }),
    ListeningHistory.deleteMany({ userId }),
    SearchHistory.deleteMany({ userId }),
    Playlist.deleteMany({ ownerId: userId }),
    Notification.deleteMany({ userId }),
    Session.deleteMany({ userId }),
    PasswordReset.deleteMany({ userId }),
    FamilyMember.deleteMany({ $or: [{ userId }, { familyId: { $in: ownedIds } }] }),
    Invitation.deleteMany({ $or: [{ invitedBy: userId }, { familyId: { $in: ownedIds } }] }),
    FamilyActivity.deleteMany({ familyId: { $in: ownedIds } }),
    Playlist.updateMany({ familyId: { $in: ownedIds } }, { $set: { familyId: null, visibility: 'private', collaborative: false } }),
    Family.deleteMany({ _id: { $in: ownedIds } }),
    // Keep the security trail but unlink it from the person.
    AuditLog.updateMany({ actorId: userId }, { $set: { actorId: null } }),
  ]);
  await User.deleteOne({ _id: userId });
}

export function userRoutes({ authenticate }) {
  const router = Router();
  router.use(authenticate);

  router.get('/me', (req, res) => ok(res, req.user.doc.toPublic()));

  router.patch('/me', validate({ body: schemas.update }), async (req, res) => {
    const user = req.user.doc;
    if (req.body.displayName) user.displayName = req.body.displayName;
    if (req.body.settings) for (const [k, v] of Object.entries(req.body.settings)) user.settings[k] = v;
    await user.save();
    return ok(res, user.toPublic());
  });

  router.patch('/me/password', validate({ body: schemas.changePassword }), async (req, res) => {
    const user = await User.findById(req.user.id).select('+passwordHash');
    if (!(await verifyPassword(user.passwordHash, req.body.currentPassword))) throw new ApiError(400, 'wrong_password', 'Your current password is not correct.');
    user.passwordHash = await hashPassword(req.body.newPassword);
    user.passwordChangedAt = new Date();
    await user.save();
    await revokeSession({ userId: user._id, _id: { $ne: req.user.sessionId } }, 'password_changed');
    await audit(req, 'user.password_changed', { targetType: 'user', targetId: user._id });
    return ok(res, { changed: true });
  });

  /** DPDP Act: the user can obtain a copy of their personal data. */
  router.get('/me/export', async (req, res) => {
    const userId = req.user.id;
    const [library, history, searches, playlists, membership, notifications, sessions] = await Promise.all([
      LibraryItem.find({ userId }, { _id: 0, kind: 1, refId: 1, createdAt: 1 }).lean(),
      ListeningHistory.find({ userId }, { _id: 0, trackId: 1, provider: 1, playedAt: 1 }).sort({ playedAt: -1 }).lean(),
      SearchHistory.find({ userId }, { _id: 0, query: 1, searchedAt: 1 }).sort({ searchedAt: -1 }).lean(),
      Playlist.find({ ownerId: userId }, { _id: 0, title: 1, description: 1, visibility: 1, trackIds: 1, createdAt: 1, updatedAt: 1 }).lean(),
      FamilyMember.findOne({ userId }, { _id: 0, familyId: 1, role: 1, createdAt: 1 }).lean(),
      Notification.find({ userId }, { _id: 0, type: 1, title: 1, createdAt: 1, readAt: 1 }).lean(),
      Session.find({ userId, revokedAt: null }, { _id: 0, device: 1, createdAt: 1, lastUsedAt: 1 }).lean(),
    ]);
    res.setHeader('Content-Disposition', 'attachment; filename="sk-music-my-data.json"');
    return ok(res, { exportedAt: new Date().toISOString(), account: req.user.doc.toPublic(), library, history, searches, playlists, family: membership, notifications, devices: sessions });
  });

  router.delete('/me', validate({ body: schemas.remove }), async (req, res) => {
    const user = await User.findById(req.user.id).select('+passwordHash');
    if (!(await verifyPassword(user.passwordHash, req.body.password))) throw new ApiError(400, 'wrong_password', 'Your password is not correct.');
    await audit(req, 'user.deleted', { actorId: null, targetType: 'user', targetId: user._id });
    await deleteUserData(user._id);
    res.clearCookie('sk_rt', { path: '/api/v1/auth' });
    return ok(res, { deleted: true });
  });

  return router;
}
