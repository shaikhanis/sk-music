import mongoose from 'mongoose';

const DAY = 86_400;

/** Listening history. Kept for 365 days, recorded only while the user allows it. */
const listeningSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  trackId: { type: String, required: true, maxlength: 64 },
  provider: { type: String, maxlength: 20, default: null },
  playedAt: { type: Date, default: Date.now },
});
listeningSchema.index({ userId: 1, playedAt: -1 });
listeningSchema.index({ playedAt: 1 }, { expireAfterSeconds: 365 * DAY });

/** Recent searches. Kept for 90 days. */
const searchSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  query: { type: String, required: true, maxlength: 120 },
  searchedAt: { type: Date, default: Date.now },
});
searchSchema.index({ userId: 1, searchedAt: -1 });
searchSchema.index({ searchedAt: 1 }, { expireAfterSeconds: 90 * DAY });

export const ListeningHistory = mongoose.models.ListeningHistory ?? mongoose.model('ListeningHistory', listeningSchema);
export const SearchHistory = mongoose.models.SearchHistory ?? mongoose.model('SearchHistory', searchSchema);
