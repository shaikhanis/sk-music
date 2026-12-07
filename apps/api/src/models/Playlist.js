import mongoose from 'mongoose';

export const MAX_PLAYLIST_TRACKS = 1000;

/**
 * Tracks are stored as an ordered array of track ids (a playlist is read and reordered as a
 * whole, and the cap keeps documents small). Track metadata lives in the catalogue.
 */
const playlistSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    familyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Family', default: null },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    visibility: { type: String, enum: ['private', 'family', 'public'], default: 'private' },
    collaborative: { type: Boolean, default: false },
    shareId: { type: String, default: null },
    artworkSeed: { type: String, maxlength: 64, default: null },
    trackIds: {
      type: [{ type: String, maxlength: 64 }],
      default: [],
      validate: [(v) => v.length <= MAX_PLAYLIST_TRACKS, `A playlist can hold up to ${MAX_PLAYLIST_TRACKS} songs.`],
    },
  },
  { timestamps: true },
);
playlistSchema.index({ ownerId: 1, updatedAt: -1 });
playlistSchema.index({ familyId: 1, updatedAt: -1 });
playlistSchema.index({ shareId: 1 }, { unique: true, partialFilterExpression: { shareId: { $type: 'string' } } });

export const Playlist = mongoose.models.Playlist ?? mongoose.model('Playlist', playlistSchema);
