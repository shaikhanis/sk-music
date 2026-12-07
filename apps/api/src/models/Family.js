import mongoose from 'mongoose';

export const FAMILY_ROLES = ['owner', 'admin', 'member'];
export const MAX_FAMILY_MEMBERS = 12;

const familySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

const memberSchema = new mongoose.Schema(
  {
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: FAMILY_ROLES, default: 'member' },
  },
  { timestamps: true },
);
// A user belongs to at most one family group.
memberSchema.index({ userId: 1 }, { unique: true });
memberSchema.index({ familyId: 1 });

const invitationSchema = new mongoose.Schema(
  {
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', required: true },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, lowercase: true, trim: true, maxlength: 254, default: null },
    codeHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    status: { type: String, enum: ['pending', 'accepted', 'declined', 'revoked'], default: 'pending' },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);
invitationSchema.index({ codeHash: 1 }, { unique: true });
invitationSchema.index({ email: 1, status: 1 });
invitationSchema.index({ familyId: 1, status: 1 });

const activitySchema = new mongoose.Schema({
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  type: { type: String, required: true, maxlength: 40 },
  text: { type: String, required: true, maxlength: 200 },
  at: { type: Date, default: Date.now },
});
activitySchema.index({ familyId: 1, at: -1 });
activitySchema.index({ at: 1 }, { expireAfterSeconds: 180 * 86_400 });

export const Family = mongoose.models.Family ?? mongoose.model('Family', familySchema);
export const FamilyMember = mongoose.models.FamilyMember ?? mongoose.model('FamilyMember', memberSchema);
export const Invitation = mongoose.models.Invitation ?? mongoose.model('Invitation', invitationSchema);
export const FamilyActivity = mongoose.models.FamilyActivity ?? mongoose.model('FamilyActivity', activitySchema);
