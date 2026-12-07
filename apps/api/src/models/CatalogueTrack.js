import mongoose from 'mongoose';

/**
 * Provider tracks (YouTube, Jamendo) that users saved or that a sync job discovered.
 * `track` is a contract-validated snapshot; playback authorisation stays in `track.rights`.
 */
const catalogueTrackSchema = new mongoose.Schema(
  {
    trackId: { type: String, required: true, maxlength: 64 },
    provider: { type: String, required: true, maxlength: 20 },
    track: { type: mongoose.Schema.Types.Mixed, required: true },
    source: { type: String, enum: ['user', 'sync'], default: 'user' },
    reviewStatus: { type: String, enum: ['auto', 'pending', 'approved', 'rejected'], default: 'auto' },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
catalogueTrackSchema.index({ trackId: 1 }, { unique: true });
catalogueTrackSchema.index({ source: 1, reviewStatus: 1, syncedAt: -1 });

/** One row per sync run, for the admin sync-status view. */
const syncRunSchema = new mongoose.Schema({
  job: { type: String, required: true, maxlength: 40 },
  status: { type: String, enum: ['running', 'succeeded', 'failed', 'skipped'], required: true },
  message: { type: String, maxlength: 300, default: '' },
  added: { type: Number, default: 0 },
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date, default: null },
});
syncRunSchema.index({ startedAt: -1 });

export const CatalogueTrack = mongoose.models.CatalogueTrack ?? mongoose.model('CatalogueTrack', catalogueTrackSchema);
export const SyncRun = mongoose.models.SyncRun ?? mongoose.model('SyncRun', syncRunSchema);
