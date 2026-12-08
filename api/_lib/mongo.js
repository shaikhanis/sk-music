/**
 * Optional MongoDB access for the /api functions (resolution cache and YouTube quota counter).
 * Used only when MONGODB_URI is set; every failure falls back to in-memory storage, so SK keeps
 * working without a database. Keys are server-built strings, never raw client objects.
 */
let pending = null;
let disabledUntil = 0;

export async function mongoCollection(name) {
  const uri = process.env.MONGODB_URI;
  if (!uri || Date.now() < disabledUntil) return null;
  try {
    const { default: mongoose } = await import('mongoose');
    if (mongoose.connection.readyState !== 1) {
      pending ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 }).catch((err) => {
        pending = null;
        throw err;
      });
      await pending;
    }
    return mongoose.connection.db.collection(name);
  } catch {
    disabledUntil = Date.now() + 60_000; // do not slow every request while the database is down
    return null;
  }
}
