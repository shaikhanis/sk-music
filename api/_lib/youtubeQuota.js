import { mongoCollection } from './mongo.js';

/**
 * Daily YouTube Data API quota tracking. The free default is 10,000 units a day, reset at
 * midnight Pacific time; search.list costs 100 units and videos.list 1, so about 99 searches.
 * Close to the limit SK stops searching and serves cached answers only, with a friendly note.
 * The count is shared through MongoDB when configured, otherwise kept per server instance.
 */
export const SEARCH_COST = 101; // search.list + videos.list
const DEFAULT_DAILY = 10_000;
const RESERVE = 0.9; // stop new searches at 90% so other quota users are never starved

export const quotaDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(date);

export function dailyLimit() {
  const n = Number.parseInt(process.env.YOUTUBE_DAILY_QUOTA ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY;
}

export function createQuota({ collection = () => mongoCollection('yt_quota'), now = () => new Date() } = {}) {
  const local = { day: null, units: 0 };
  const sync = (day) => {
    if (local.day !== day) Object.assign(local, { day, units: 0 });
  };
  return {
    async used() {
      const day = quotaDay(now());
      sync(day);
      const col = await collection();
      if (!col) return local.units;
      const doc = await col.findOne({ _id: day }).catch(() => null);
      return Math.max(local.units, doc?.units ?? 0);
    },
    async add(units) {
      const day = quotaDay(now());
      sync(day);
      local.units += units;
      const col = await collection();
      await col?.updateOne({ _id: day }, { $inc: { units } }, { upsert: true }).catch(() => null);
    },
    /** True when a new search would go past the reserve. */
    async nearLimit() {
      return (await this.used()) + SEARCH_COST > dailyLimit() * RESERVE;
    },
    async status() {
      const used = await this.used();
      const limit = dailyLimit();
      return { used, limit, searchesLeft: Math.max(0, Math.floor((limit * RESERVE - used) / SEARCH_COST)) };
    },
  };
}

export const youtubeQuota = createQuota();
