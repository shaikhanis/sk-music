import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema(
  {
    theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
    motion: { type: String, enum: ['system', 'reduce'], default: 'system' },
    allowYouTube: { type: Boolean, default: true },
    rememberHistory: { type: Boolean, default: true },
    personalised: { type: Boolean, default: true },
    rememberSearches: { type: Boolean, default: true },
    volume: { type: Number, min: 0, max: 1, default: 0.8 },
    autoplay: { type: Boolean, default: true },
    smartContinue: { type: Boolean, default: true },
    voiceLanguage: { type: String, enum: ['en-IN', 'hi-IN'], default: 'en-IN' },
    preferredLanguages: { type: [{ type: String, maxlength: 20 }], default: ['hindi', 'english'] },
    favouriteGenres: { type: [{ type: String, maxlength: 20 }], default: [] },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    displayName: { type: String, required: true, trim: true, maxlength: 60 },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    settings: { type: settingsSchema, default: () => ({}) },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, default: null, select: false },
    passwordChangedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ createdAt: -1 });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this.id,
    email: this.email,
    displayName: this.displayName,
    role: this.role,
    settings: this.settings?.toObject ? this.settings.toObject() : this.settings,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
