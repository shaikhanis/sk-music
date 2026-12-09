import { mongoCollection } from './mongo.js';

/**
 * Cache of free-text request → YouTube resolution ({videoId, alternates, title, channel,
 * resolvedAt}). Successful, validated answers are kept long; failures briefly, so a song that
 * appears later is found. In memory (bounded) and, with MONGODB_URI, in MongoDB.
 */
// A validated answer is reused for 30 days, the longest the YouTube API Services Developer
// Policies allow API data to be kept without refreshing; the next play after that looks it up
// again. A removed upload is caught sooner by the player (error → alternate → fresh lookup).
export const SUCCESS_TTL_MS = 30 * 24 * 3600_000;
export const FAILURE_TTL_MS = 30 * 60_000;

export function createResolveStore({ max = 2000, collection = () => mongoCollection('yt_resolutions'), now = () => Date.now() } = {}) {
  const memory = new Map();
  const fresh = (entry) => entry && now() - entry.at < (entry.ok ? SUCCESS_TTL_MS : FAILURE_TTL_MS);
  return {
    async get(key) {
      const hit = memory.get(key);
      if (fresh(hit)) return hit;
      if (hit) memory.delete(key);
      const col = await collection();
      const doc = col ? await col.findOne({ _id: String(key) }).catch(() => null) : null;
      if (!doc || !fresh(doc)) return null;
      const entry = { ok: Boolean(doc.ok), value: doc.value ?? null, at: doc.at };
      memory.set(key, entry);
      return entry;
    },
    async set(key, value, { ok }) {
      const entry = { ok: Boolean(ok), value, at: now() };
      if (memory.size >= max) memory.delete(memory.keys().next().value);
      memory.set(key, entry);
      const col = await collection();
      await col?.updateOne({ _id: String(key) }, { $set: entry }, { upsert: true }).catch(() => null);
    },
  };
}

export const resolveStore = createResolveStore();
