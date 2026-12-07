import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true, maxlength: 40 },
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, maxlength: 300, default: '' },
  link: { type: String, maxlength: 200, default: null },
  data: { type: mongoose.Schema.Types.Mixed, default: null },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86_400 });

export const Notification = mongoose.models.Notification ?? mongoose.model('Notification', notificationSchema);
