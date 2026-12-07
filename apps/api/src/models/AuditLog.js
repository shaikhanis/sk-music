import mongoose from 'mongoose';

/** Security and admin events. Holds ids and actions only, never passwords or tokens. */
const auditSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  action: { type: String, required: true, maxlength: 60 },
  targetType: { type: String, maxlength: 30, default: null },
  targetId: { type: String, maxlength: 64, default: null },
  meta: { type: mongoose.Schema.Types.Mixed, default: null },
  requestId: { type: String, maxlength: 40, default: null },
  at: { type: Date, default: Date.now },
});
auditSchema.index({ at: -1 });
auditSchema.index({ actorId: 1, at: -1 });
auditSchema.index({ action: 1, at: -1 });
auditSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86_400 });

export const AuditLog = mongoose.models.AuditLog ?? mongoose.model('AuditLog', auditSchema);
