import mongoose from 'mongoose';

/** Liked songs, saved albums and films, followed artists: one row per (user, kind, item). */
const libraryItemSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['track', 'album', 'artist', 'movie'], required: true },
    refId: { type: String, required: true, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
libraryItemSchema.index({ userId: 1, kind: 1, refId: 1 }, { unique: true });
libraryItemSchema.index({ userId: 1, kind: 1, createdAt: -1 });

export const LibraryItem = mongoose.models.LibraryItem ?? mongoose.model('LibraryItem', libraryItemSchema);
