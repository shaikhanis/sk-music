#!/usr/bin/env node
/**
 * Expands SK's metadata catalogue and pre-resolves official YouTube uploads, OFFLINE, into a JSON
 * seed. Metadata only: titles, artists, albums, years, artwork links and YouTube video ids.
 * It never downloads, stores or proxies audio or video (not even Apple's preview clips).
 *
 *   node scripts/build-catalogue-seed.mjs --dry-run
 *       Shows what would be fetched and the YouTube quota it would use. No network, no files.
 *
 *   node scripts/build-catalogue-seed.mjs --terms "Arijit Singh,Coke Studio,bollywood 2015"
 *       1. metadata: Apple's iTunes Search API (no key; ~20 calls a minute, so 3.2 s apart);
 *       2. verify: for each new song, one YouTube Data API search (YOUTUBE_API_KEY from the
 *          environment or the repo-root .env.local), accepted only through the same strict
 *          matcher the app uses (same song, official channel, not a cover/remix), with up to
 *          three ranked alternates.
 *
 * Options:
 *   --terms a,b,c        search terms (default: a built-in list of singers, labels and years)
 *   --terms-file f.txt   one term per line
 *   --out file.json      default data/catalogue-seed.json
 *   --max-searches N     YouTube searches this run (default 90 ≈ 9,090 of the 10,000 daily units)
 *   --batch N            songs per batch; the file is saved after every batch (default 10)
 *   --metadata-only      skip step 2 (no key needed)
 *   --dry-run            plan only
 *
 * Resume: run it again with the same --out. Songs already verified (or already checked and
 * not found) are skipped, so a run that stopped at the quota continues tomorrow.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SEARCH_UNITS = 101; // search.list (100) + videos.list (1)
export const DEFAULT_TERMS = [
  'Arijit Singh', 'Shreya Ghoshal', 'Atif Aslam', 'Jubin Nautiyal', 'Neha Kakkar', 'Sonu Nigam', 'KK', 'Sunidhi Chauhan',
  'Kishore Kumar', 'Lata Mangeshkar', 'Mohammed Rafi', 'Asha Bhosle', 'Kumar Sanu', 'Udit Narayan', 'Alka Yagnik',
  'Diljit Dosanjh', 'AP Dhillon', 'Karan Aujla', 'Coke Studio Pakistan', 'Ali Zafar', 'Rahat Fateh Ali Khan', 'Nusrat Fateh Ali Khan',
  'Jagjit Singh', 'Ghulam Ali', 'Anirudh Ravichander', 'Sid Sriram', 'A. R. Rahman', 'Pritam', 'Vishal-Shekhar',
  ...Array.from({ length: 27 }, (_, i) => `bollywood ${2000 + i}`),
];

export function parseArgs(argv) {
  const opts = { terms: null, termsFile: null, out: path.join(root, 'data/catalogue-seed.json'), maxSearches: 90, batch: 10, metadataOnly: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--terms') opts.terms = String(next() ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    else if (a === '--terms-file') opts.termsFile = next();
    else if (a === '--out') opts.out = path.resolve(next());
    else if (a === '--max-searches') opts.maxSearches = Math.max(0, Number.parseInt(next(), 10) || 0);
    else if (a === '--batch') opts.batch = Math.max(1, Number.parseInt(next(), 10) || 10);
    else if (a === '--metadata-only') opts.metadataOnly = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else throw new Error(`Unknown option ${a}`);
  }
  return opts;
}

/** A seed entry: public metadata only. */
export function seedEntry(song) {
  return {
    appleId: song.providerTrackId,
    title: song.title,
    artist: song.artist,
    album: song.album ?? null,
    movieTitle: song.movieTitle ?? null,
    year: song.year ?? null,
    durationSec: song.durationSec ?? 0,
    language: song.language ?? null,
    artwork: song.artwork ?? null,
    youtube: null, // { videoId, alternates, channel, why, verifiedAt } once verified
    checkedAt: null, // set when a search ran (found or not), so resumes skip it
  };
}

/** Songs still to verify, oldest first, at most `maxSearches`. */
export function pendingSongs(seed, maxSearches) {
  return Object.values(seed.songs).filter((s) => !s.youtube && !s.checkedAt).slice(0, maxSearches);
}

export function loadSeed(file) {
  try {
    const seed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (seed && typeof seed.songs === 'object') return seed;
  } catch {
    // no seed yet
  }
  return { generatedAt: null, note: 'Metadata and YouTube video ids only. No audio is stored.', songs: {} };
}

function saveSeed(file, seed) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  seed.generatedAt = new Date().toISOString();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(seed, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

/** YOUTUBE_API_KEY from the environment or the repo-root .env.local (never printed). */
function youtubeKey() {
  if (process.env.YOUTUBE_API_KEY) return process.env.YOUTUBE_API_KEY;
  for (const name of ['.env.local', '.env']) {
    try {
      const line = fs.readFileSync(path.join(root, name), 'utf8').split(/\r?\n/).find((l) => /^\s*YOUTUBE_API_KEY\s*=/.test(l));
      const value = line?.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
      if (value) return value;
    } catch {
      // file absent
    }
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const terms = opts.termsFile ? fs.readFileSync(opts.termsFile, 'utf8').split(/\r?\n/).map((t) => t.trim()).filter(Boolean) : opts.terms ?? DEFAULT_TERMS;
  const seed = loadSeed(opts.out);
  const known = Object.keys(seed.songs).length;

  if (opts.dryRun) {
    const pending = pendingSongs(seed, opts.maxSearches).length;
    console.log(`Dry run. ${terms.length} search terms → Apple metadata (about ${Math.ceil((terms.length * 3.2) / 60)} min).`);
    console.log(`Seed ${path.relative(root, opts.out)}: ${known} songs, ${Object.values(seed.songs).filter((s) => s.youtube).length} verified.`);
    console.log(opts.metadataOnly ? 'YouTube verification skipped (--metadata-only).' : `YouTube: up to ${opts.maxSearches} searches this run (${opts.maxSearches * SEARCH_UNITS} units); ${pending} songs already waiting.`);
    return;
  }

  const { normalizeItunesSong } = await import('../packages/music-engine/src/providers/itunes.js');
  const { itunesSearchRaw } = await import('../api/_lib/itunes.js');

  // 1. Metadata from Apple (public search, no key).
  let added = 0;
  for (const [i, term] of terms.entries()) {
    try {
      const results = await itunesSearchRaw({ term, entity: 'song', country: 'IN', limit: 50 });
      for (const r of results) {
        const song = normalizeItunesSong(r);
        if (!song || seed.songs[song.providerTrackId]) continue;
        seed.songs[song.providerTrackId] = seedEntry(song);
        added += 1;
      }
    } catch (err) {
      console.warn(`Apple search failed for “${term}”: ${err.code ?? err.message}`);
    }
    if (i % opts.batch === opts.batch - 1) saveSeed(opts.out, seed);
    await sleep(3200);
  }
  saveSeed(opts.out, seed);
  console.log(`Metadata: ${added} new songs (${Object.keys(seed.songs).length} in the seed).`);
  if (opts.metadataOnly) return;

  // 2. Verify official YouTube uploads, within the quota, resumable.
  const key = youtubeKey();
  if (!key) {
    console.log('No YOUTUBE_API_KEY: skipping YouTube verification. Add it to .env.local and run again to continue.');
    return;
  }
  const { searchYouTube } = await import('../api/youtube/search.js');
  const { selectSource, sourceQuery } = await import('../packages/music-engine/src/playback/selectSource.js');
  const todo = pendingSongs(seed, opts.maxSearches);
  let found = 0;
  for (const [i, entry] of todo.entries()) {
    const song = { title: entry.title, artistNames: entry.artist.split(/\s*(?:,|&)\s*/), movieTitle: entry.movieTitle, durationSec: entry.durationSec, language: entry.language };
    try {
      const results = await searchYouTube({ q: sourceQuery(song), limit: 8, region: 'IN', key });
      const best = selectSource(song, results);
      entry.checkedAt = new Date().toISOString();
      if (best.status === 'resolved') {
        entry.youtube = { videoId: best.source.providerTrackId, alternates: best.alternates.map((a) => a.providerTrackId), channel: best.source.sourceMeta?.channelTitle ?? null, why: best.why, verifiedAt: entry.checkedAt };
        found += 1;
      }
    } catch (err) {
      if (err.code === 'quota_exceeded') {
        console.log('YouTube quota used up for today. Run again tomorrow to continue.');
        break;
      }
      console.warn(`YouTube search failed for “${entry.title}”: ${err.code ?? 'error'}`);
    }
    if (i % opts.batch === opts.batch - 1) saveSeed(opts.out, seed);
    await sleep(250);
  }
  saveSeed(opts.out, seed);
  console.log(`YouTube: ${found} of ${todo.length} checked songs have a verified official upload.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
