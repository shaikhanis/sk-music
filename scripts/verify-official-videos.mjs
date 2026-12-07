#!/usr/bin/env node
/**
 * Verifies the curated official YouTube uploads for catalogue songs.
 *
 *   node scripts/verify-official-videos.mjs --check
 *       Re-checks every entry in packages/music-engine/src/playback/officialVideos.js.
 *       Exits 1 if any entry is no longer public, embeddable and official for its song.
 *
 *   node scripts/verify-official-videos.mjs --pick candidates.json [more.json …] --out picked.json
 *       Takes candidate ids ({ "<trackId>": ["videoId", …] }), keeps only those that pass the
 *       same strict matcher the app uses at play time, and writes the best one per song.
 *
 *   node scripts/verify-official-videos.mjs --write picked.json
 *       Writes a picked list into officialVideos.js (then run --check).
 *
 * Checks use YouTube's public oEmbed endpoint (no API key). oEmbed answers only for public or
 * unlisted videos whose owner allows embedding, and names the uploading channel. The channel
 * and title are then scored by `scoreCandidate`: the same song title, no cover/remix/karaoke,
 * and an official channel (the artist's "- Topic" channel, the artist's own channel or VEVO,
 * or a record label channel that names the artist or film). Nothing else is accepted.
 */
import fs from 'node:fs';
import { createMusicEngine, normalizeYouTubeOEmbed, scoreCandidate } from '../packages/music-engine/src/index.js';
import { OFFICIAL_VIDEOS } from '../packages/music-engine/src/playback/officialVideos.js';

const args = process.argv.slice(2);
const { catalogue } = createMusicEngine();

const songOf = (track) => ({
  title: track.title,
  artistNames: catalogue.names(track.artistIds),
  composerNames: catalogue.names(track.composerIds ?? []),
  language: track.language ?? null,
  movieTitle: track.movieId ? catalogue.getMovie(track.movieId)?.title ?? null : null,
  durationSec: track.durationSec,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const oembedCache = new Map();
async function oembed(id) {
  if (oembedCache.has(id)) return oembedCache.get(id);
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  let result = { ok: false, reason: 'network_error' };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'sk-music-verifier' }, signal: AbortSignal.timeout(10_000) });
      if (res.status === 200) result = { ok: true, track: normalizeYouTubeOEmbed(id, await res.json()) };
      else if (res.status === 401 || res.status === 403) result = { ok: false, reason: 'not_embeddable' };
      else if (res.status === 404 || res.status === 400) result = { ok: false, reason: 'not_found' };
      else result = { ok: false, reason: `http_${res.status}` };
      if (res.status !== 429 && res.status < 500) break;
    } catch {
      result = { ok: false, reason: 'network_error' };
    }
    await sleep(1000 * (attempt + 1));
  }
  oembedCache.set(id, result);
  return result;
}

/** Runs `fn` over `items` with limited concurrency, keeping order. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/**
 * Uploads a person rejected on review although every word of the song title appears in them:
 * a different song ("Hanuman Ashtak … Shree Hanuman Chalisa") or a different album version.
 */
const REVIEWED_REJECTIONS = {
  'hanuman-chalisa': ['MeaVRC453M0'], // Hanuman Ashtak, not the Chalisa
  raabta: ['iYy9kr45d1o'], // the "Siyah Raatein" version, not the main Raabta
};

async function verify(trackId, videoId) {
  const track = catalogue.getTrack(trackId);
  if (!track) return { ok: false, reason: 'unknown_track' };
  if (REVIEWED_REJECTIONS[trackId]?.includes(videoId)) return { ok: false, reason: 'rejected_on_review' };
  const o = await oembed(videoId);
  if (!o.ok || !o.track) return { ok: false, reason: o.reason ?? 'no_details' };
  const scored = scoreCandidate(songOf(track), o.track);
  if (!scored) return { ok: false, reason: 'not_official_or_not_this_song', channel: o.track.sourceMeta.channelTitle, title: o.track.title };
  return { ok: true, score: scored.score, why: scored.why, channel: o.track.sourceMeta.channelTitle, title: o.track.title };
}

async function check() {
  const entries = Object.entries(OFFICIAL_VIDEOS);
  const results = await mapLimit(entries, 6, ([trackId, videoId]) => verify(trackId, videoId));
  const failed = entries.map((e, i) => [...e, results[i]]).filter(([, , r]) => !r.ok);
  const total = catalogue.allTracks().length;
  console.log(`${entries.length - failed.length} of ${entries.length} curated videos verified (catalogue: ${total} songs).`);
  for (const [trackId, videoId, r] of failed) console.log(`  FAIL ${trackId} ${videoId}: ${r.reason}${r.channel ? ` (${r.channel} | ${r.title})` : ''}`);
  process.exitCode = failed.length ? 1 : 0;
}

async function pick(files, outFile) {
  const candidates = {};
  for (const f of files) {
    for (const [trackId, ids] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) {
      candidates[trackId] = [...new Set([...(candidates[trackId] ?? []), ...ids.filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))])];
    }
  }
  const trackIds = Object.keys(candidates);
  const picked = {};
  const report = [];
  await mapLimit(trackIds, 4, async (trackId) => {
    const tried = await Promise.all(candidates[trackId].map(async (id) => ({ id, ...(await verify(trackId, id)) })));
    const best = tried.filter((t) => t.ok).sort((a, b) => b.score - a.score)[0];
    if (best) picked[trackId] = best.id;
    report.push({ trackId, picked: best ?? null, tried: tried.length });
  });
  const ordered = Object.fromEntries(catalogue.allTracks().map((t) => t.id).filter((id) => picked[id]).map((id) => [id, picked[id]]));
  fs.writeFileSync(outFile, JSON.stringify(ordered, null, 2));
  const missing = catalogue.allTracks().map((t) => t.id).filter((id) => !picked[id]);
  console.log(`Picked ${Object.keys(ordered).length} of ${catalogue.allTracks().length} songs → ${outFile}`);
  fs.writeFileSync(`${outFile}.report.json`, JSON.stringify({ missing, report }, null, 2));
  console.log(`Missing (${missing.length}): ${missing.join(', ')}`);
}

function write(file) {
  const picked = JSON.parse(fs.readFileSync(file, 'utf8'));
  const target = new URL('../packages/music-engine/src/playback/officialVideos.js', import.meta.url);
  const src = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
  const body = Object.entries(picked)
    .map(([trackId, videoId]) => `  '${trackId}': '${videoId}',`)
    .join('\n');
  const next = src.replace(/export const OFFICIAL_VIDEOS = Object\.freeze\(\{[\s\S]*?\}\);/, () => `export const OFFICIAL_VIDEOS = Object.freeze({\n${body}\n});`);
  fs.writeFileSync(target, next);
  console.log(`Wrote ${Object.keys(picked).length} entries.`);
}

if (args[0] === '--check') await check();
else if (args[0] === '--write') write(args[1]);
else if (args[0] === '--pick') {
  const outAt = args.indexOf('--out');
  if (outAt < 0) throw new Error('--out <file> is required');
  await pick(args.slice(1, outAt), args[outAt + 1]);
} else {
  console.log('Usage: --check | --pick <candidates.json…> --out <picked.json> | --write <picked.json>');
  process.exitCode = 2;
}
