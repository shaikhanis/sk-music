import { isPlayable } from '@sk/api-contracts';
import { selectSource, sourceQuery } from '@sk/music-engine/playback/selectSource';
import { resolveTrack } from '@sk/music-engine/playback/resolveTrack';
import { rankYouTubeResults } from '@sk/music-engine/playback/youtubeRank';
import { officialVideoFor } from '@sk/music-engine/playback/officialVideos';
import { previewSource } from '@sk/music-engine/providers/itunes';
import { streamsActions, RESOLUTION_TTL_MS } from '../../features/streams/streamsSlice.js';

/**
 * Finds an authorised, full-length playable version of a track when the listener taps it.
 *
 * - Provider tracks (YouTube, Jamendo, Audius, Internet Archive) play as themselves when their
 *   rights allow it.
 * - Songs that are metadata only (the SK catalogue, Apple charts and new releases) are resolved
 *   lazily, one song per tap, through the shared `resolveTrack` order
 *   (packages/music-engine/src/playback/resolveTrack.js):
 *     1. free:      the artist's own full-length, ad-free recording on Jamendo (JAMENDO_CLIENT_ID,
 *                   optional), Audius (verified artist account, no key) or an Internet Archive
 *                   netlabel release (Creative Commons, no key), only on a confident match;
 *     2. catalogue: the curated official YouTube upload, checked again now (public, embeddable);
 *     3. youtube:   the official video Wikidata records for the song (no key), then SK's cached,
 *                   quota-guarded YouTube lookup through the strict matcher, with ranked
 *                   alternates that the player tries in turn if YouTube refuses an embed.
 *   Only when all of these fail (or today's free YouTube quota is used up) does Apple's
 *   30-second preview of the SAME recording play, always labelled "Preview". Nothing else is
 *   ever substituted: without any of these, the answer is "unavailable".
 * - A validated answer is remembered (Redux, persisted) and reused; a source that later fails to
 *   play is forgotten and excluded, so "Try another version" looks for the next one.
 *
 * @returns {Promise<{status: 'resolved', source: object, why: string|null, alternates?: object[], tier?: string}
 *   | {status: 'unavailable', reason: string}>}
 */
// Answers that mean the curated video really is gone or blocked (anything else is a failed check).
const CURATED_GONE = new Set(['not_found', 'not_embeddable', 'invalid_id']);
// The free tier must never hold up a song for long: after this, YouTube is asked instead.
const FREE_TIER_TIMEOUT_MS = 4000;

/** Internal notes on why a preview played (admin diagnostics only; never shown to listeners). */
export const PREVIEW_WHY = {
  not_configured: 'preview: no full-length provider is connected',
  no_authorized_match: 'preview: no authorised full-length version was found',
  youtube_disabled: 'preview: the full song is only on YouTube, which is turned off in Settings',
  quota_exceeded: 'preview: the YouTube quota is used up today',
  quota_low: 'preview: the free YouTube searches are used up today',
  rate_limited: 'preview: too many new lookups right now',
  network_error: 'preview: the full-length provider could not be reached',
};

function curatedSource(videoId, song) {
  const artist = song.artistNames.join(', ') || 'YouTube';
  return {
    id: `youtube:${videoId}`,
    title: song.title,
    artist,
    artistIds: [],
    album: null,
    artwork: null,
    duration: song.durationSec ?? 0,
    durationSec: song.durationSec ?? 0,
    year: null,
    genres: [],
    moods: [],
    provider: 'youtube',
    providerTrackId: videoId,
    playbackType: 'youtube_embed',
    playbackAvailability: 'available',
    streamUrl: null,
    rights: {
      streaming: true,
      download: false,
      commercialUse: false,
      license: 'YouTube Terms of Service (official embedded player)',
      licenseUrl: 'https://www.youtube.com/t/terms',
      attribution: 'Official upload on YouTube',
      sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
    },
    sourceMeta: { channelTitle: null, channelId: null, licensedContent: true },
  };
}

/** "Atif Aslam, Shreya Ghoshal & Pritam" → ['Atif Aslam', 'Shreya Ghoshal', 'Pritam'] */
const splitArtists = (artist = '') =>
  String(artist)
    .split(/\s*(?:,|&| and | x | feat\.? | ft\.? )\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

const QUOTA_REASONS = new Set(['quota_exceeded', 'quota_low']);
/** Errors meaning a provider itself is down (not "no match"): skip it for ten minutes. */
const UPSTREAM_DOWN = new Set(['upstream_timeout', 'upstream_unreachable', 'network_error']);
const PROVIDER_DOWN_MS = 10 * 60_000;

/** Resolves to `fallback` if `promise` takes longer than `ms`. */
const within = (promise, ms, fallback = null) =>
  Promise.race([Promise.resolve(promise).catch(() => fallback), new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]);

const sameName = (a, b) => {
  const f = (s) => String(s ?? '').toLowerCase().replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
  return Boolean(f(a)) && f(a) === f(b);
};

export function createSourceResolver({ api, catalogue, getState, dispatch, freeTimeoutMs = FREE_TIER_TIMEOUT_MS, now = () => Date.now() }) {
  const inFlight = new Map();
  const providerDown = new Map(); // provider → skip until (ms)
  // Ranked alternates of tracks found by name (resolveQuery), tried if YouTube refuses the embed.
  const queryAlternates = new Map();
  // Sources that failed to play for a song (embed refused, file broken): never picked again for it.
  const failed = new Map(); // trackId → Set(sourceId)

  const unavailable = (reason) => ({ status: 'unavailable', reason });
  const allowed = (source) => source.playbackType !== 'youtube_embed' || getState().settings.allowYouTube;
  const isFailed = (trackId, sourceId) => Boolean(failed.get(trackId)?.has(sourceId));
  const usable = (trackId) => (c) => c && !isFailed(trackId, c.id);

  function registerSources(tracks) {
    catalogue.registerExternalTracks(tracks);
    const known = tracks.filter((t) => catalogue.getTrack(t.id));
    if (known.length) dispatch(streamsActions.addTracks(known));
  }

  const songOf = (track) => {
    const names = catalogue.names(track.artistIds ?? []);
    return {
      title: track.title,
      artistNames: names.length ? names : splitArtists(track.artist),
      composerNames: catalogue.names(track.composerIds ?? []),
      language: track.language ?? null,
      movieTitle: track.movieId ? catalogue.getMovie(track.movieId)?.title ?? null : track.movieTitle ?? null,
      durationSec: track.durationSec,
    };
  };

  function adoptSource(track, candidate, why, alternates = []) {
    const pool = [candidate, ...alternates].filter(usable(track.id));
    if (!pool.length) return null;
    registerSources(pool);
    const [first, ...rest] = pool;
    const source = catalogue.getTrack(first.id);
    if (!source) return unavailable('unavailable');
    dispatch(streamsActions.setResolution({ trackId: track.id, status: 'resolved', sourceId: source.id, why }));
    return { status: 'resolved', source, why, alternates: rest.map((a) => catalogue.getTrack(a.id)).filter(Boolean) };
  }

  /** Apple's preview of this exact recording, labelled "Preview" (not cached: a full version may appear later). */
  function previewFor(track, reason) {
    if (getState().settings.allowPreviews === false) return null; // the listener turned previews off
    const candidate = previewSource(track);
    if (!candidate || isFailed(track.id, candidate.id)) return null;
    catalogue.registerExternalTracks([candidate]);
    const source = catalogue.getTrack(candidate.id);
    if (!source || !isPlayable(source)) return null;
    return { status: 'resolved', source, why: PREVIEW_WHY[reason] ?? PREVIEW_WHY.no_authorized_match, tier: 'preview' };
  }

  /** The last fallback: no full-length source exists right now. */
  const orPreview = (track, reason) => previewFor(track, reason) ?? unavailable(reason);

  /**
   * The official video Wikidata records for this title, if oEmbed says it is public and
   * embeddable and the strict matcher accepts its channel and title. No API key needed.
   */
  async function resolveKnownOfficial(track, song) {
    if (typeof api.officialYouTube !== 'function') return null;
    const res = await api.officialYouTube(song.title).catch(() => null);
    if (!res?.ok || !Array.isArray(res.data) || !res.data.length) return null;
    const result = selectSource(song, res.data.filter(usable(track.id)));
    return result.status === 'resolved' ? adoptSource(track, result.source, result.why, result.alternates) : null;
  }

  /**
   * The curated official upload, if it is still public and embeddable. No API key needed. When
   * the check itself cannot run right now (offline, rate limited, YouTube busy), the upload
   * verified when it was curated is used as is: YouTube's own player reports a removed video,
   * and the controller then tries the next source.
   */
  async function resolveCurated(track, song, lookup) {
    const videoId = officialVideoFor(track.id);
    if (!videoId || isFailed(track.id, `youtube:${videoId}`)) return null;
    const res = await lookup;
    if (res?.ok && res.data) {
      const result = selectSource(song, [res.data]);
      return result.status === 'resolved' ? adoptSource(track, result.source, result.why) : null;
    }
    if (CURATED_GONE.has(res?.error?.code)) return null;
    return adoptSource(track, curatedSource(videoId, song), 'the official upload chosen for this song');
  }

  /** Internet Archive netlabels: only a release whose own artist is this song's artist is opened. */
  async function archiveCandidates(song) {
    if (typeof api.searchArchive !== 'function' || typeof api.archiveRelease !== 'function') return [];
    const artist = song.artistNames[0];
    if (!artist) return [];
    const res = await watch('archive', api.searchArchive(`${song.title} ${artist}`));
    const items = (res?.ok ? res.data?.items ?? [] : []).filter((item) => sameName(item.artist, artist)).slice(0, 2);
    const releases = await Promise.all(items.map((item) => api.archiveRelease(item.id).catch(() => null)));
    return releases.flatMap((r) => (r?.ok ? r.data?.tracks ?? [] : []));
  }

  /**
   * A free provider that timed out or could not be reached is skipped for a while, so one
   * slow service never delays every song (and never fills the console with the same error).
   */
  const isDown = (name) => (providerDown.get(name) ?? 0) > now();
  const watch = (name, promise) =>
    Promise.resolve(promise).then(
      (res) => {
        if (UPSTREAM_DOWN.has(res?.error?.code)) providerDown.set(name, now() + PROVIDER_DOWN_MS);
        return res;
      },
      (err) => {
        providerDown.set(name, now() + PROVIDER_DOWN_MS);
        throw err;
      },
    );

  /** Tier 1: the artist's own full-length recording from a free licensed provider (ad-free). */
  async function resolveFree(track, song, providers) {
    const q = `${song.title} ${song.artistNames[0] ?? ''}`.trim();
    const calls = [];
    if (providers.jamendo?.search && typeof api.searchJamendo === 'function' && !isDown('jamendo')) calls.push(watch('jamendo', api.searchJamendo(q, 10)).then((r) => (r?.ok ? r.data : [])));
    if (providers.audius?.search !== false && typeof api.searchAudius === 'function' && !isDown('audius')) calls.push(watch('audius', api.searchAudius(q, 10)).then((r) => (r?.ok ? r.data : [])));
    if (!isDown('archive')) calls.push(archiveCandidates(song));
    const lists = await Promise.all(calls.map((c) => Promise.resolve(c).catch(() => [])));
    const candidates = lists.flat().filter((c) => c?.playbackType === 'direct_audio').filter(usable(track.id));
    if (!candidates.length) return null;
    const result = selectSource(song, candidates);
    // Nothing found here says nothing about the song: the YouTube tier gives the reason.
    return result.status === 'resolved' ? adoptSource(track, result.source, result.why) : null;
  }

  /** YouTube candidates for a song: SK's cached lookup (server + this device), else a plain search. */
  async function youTubeCandidates(song) {
    const query = sourceQuery(song);
    if (typeof api.resolveYouTube === 'function') {
      const res = await api.resolveYouTube(query, { region: getState().settings.discoveryCountry ?? 'IN' });
      if (res?.ok) return { ok: true, tracks: Array.isArray(res.data?.tracks) ? res.data.tracks : [] };
      const code = res?.error?.code;
      if (code === 'no_match') return { ok: true, tracks: [] };
      return { ok: false, code };
    }
    const res = await api.searchYouTube(query, 8);
    if (res?.ok) return { ok: true, tracks: Array.isArray(res.data) ? res.data : [] };
    return { ok: false, code: res?.error?.code };
  }

  /** Tier 3: YouTube's official player — Wikidata's official video, then a lookup by name. */
  async function resolveYouTubeTier(track, song, providers, youTubeAllowed) {
    if (!youTubeAllowed) return unavailable(officialVideoFor(track.id) || providers.youtube?.search ? 'youtube_disabled' : 'not_configured');
    const known = await resolveKnownOfficial(track, song);
    if (known) return known;
    if (!providers.youtube?.search) return unavailable(providers.error === 'network_error' ? 'network_error' : 'not_configured');
    const res = await youTubeCandidates(song);
    if (!res.ok) {
      const code = res.code;
      return unavailable(QUOTA_REASONS.has(code) ? code : code === 'provider_not_configured' ? 'not_configured' : code === 'rate_limited' ? 'rate_limited' : 'network_error');
    }
    const candidates = res.tracks.filter(usable(track.id));
    const result = selectSource(song, candidates);
    if (result.status === 'resolved') return adoptSource(track, result.source, result.why, result.alternates);
    // The same results ranked for the request: only an official channel is accepted for a known song.
    const ranked = rankYouTubeResults(sourceQuery(song), candidates, { expectedSec: song.durationSec ?? 0 }).ranked.filter((r) => r.official);
    if (ranked.length) return adoptSource(track, ranked[0].track, ranked[0].why, ranked.slice(1).map((r) => r.track));
    return unavailable('no_authorized_match');
  }

  async function resolveMetadataSong(track) {
    const cached = getState().streams.resolutions[track.id];
    if (cached && Date.now() - cached.at < (RESOLUTION_TTL_MS[cached.status] ?? 0)) {
      const source = cached.sourceId ? catalogue.getTrack(cached.sourceId) : null;
      if (cached.status === 'resolved' && source && isPlayable(source) && !isFailed(track.id, source.id)) {
        if (allowed(source)) return { status: 'resolved', source, why: cached.why, alternates: [] };
      } else if (cached.status === 'unavailable' && cached.reason === 'no_authorized_match' && !officialVideoFor(track.id)) {
        // Looked for recently and nothing was found: don't spend quota again yet.
        return orPreview(track, cached.reason);
      }
    }

    const song = songOf(track);
    const youTubeAllowed = getState().settings.allowYouTube;
    let providers = null;
    const getProviders = async () => (providers ??= await api.providers());
    // The curated upload's check starts now, in parallel with the free tier, so it is ready at once.
    const curatedId = youTubeAllowed ? officialVideoFor(track.id) : null;
    const curatedLookup = curatedId && typeof api.lookupYouTube === 'function' ? api.lookupYouTube(curatedId).catch(() => null) : null;

    const result = await resolveTrack(track, {
      tiers: [
        { name: 'free', run: async () => within(resolveFree(track, song, await getProviders()), freeTimeoutMs) },
        { name: 'catalogue', run: () => (curatedLookup ? resolveCurated(track, song, curatedLookup) : null) },
        { name: 'youtube', run: async () => resolveYouTubeTier(track, song, await getProviders(), youTubeAllowed) },
      ],
    });
    if (result.status === 'resolved') return { status: 'resolved', source: result.source, why: result.why, alternates: result.alternates, tier: result.tier };
    if (result.reason === 'no_authorized_match') dispatch(streamsActions.setResolution({ trackId: track.id, status: 'unavailable', reason: 'no_authorized_match' }));
    return orPreview(track, result.reason);
  }

  /**
   * Any song by name, outside every catalogue ("play Kesariya" when nothing else knows it): the
   * best YouTube upload for the request plus ranked alternates, through SK's cached, quota-guarded
   * server lookup. Called only on submit or a voice command.
   */
  async function resolveQuery(q) {
    if (!getState().settings.allowYouTube) return unavailable('youtube_disabled');
    if (typeof api.resolveYouTube !== 'function') return unavailable('not_configured');
    const res = await api.resolveYouTube(q, { region: getState().settings.discoveryCountry ?? 'IN' }).catch(() => null);
    if (!res?.ok) {
      const code = res?.error?.code;
      const reason = { provider_not_configured: 'not_configured', no_match: 'no_authorized_match', quota_low: 'quota_low', quota_exceeded: 'quota_exceeded', rate_limited: 'rate_limited' }[code] ?? 'network_error';
      return unavailable(reason);
    }
    const tracks = Array.isArray(res.data?.tracks) ? res.data.tracks : [];
    registerSources(tracks);
    const playable = tracks.map((t) => catalogue.getTrack(t.id)).filter((t) => t && isPlayable(t));
    if (!playable.length) return unavailable('no_authorized_match');
    queryAlternates.set(playable[0].id, playable.slice(1));
    if (queryAlternates.size > 200) queryAlternates.delete(queryAlternates.keys().next().value);
    return { status: 'resolved', source: playable[0], alternates: playable.slice(1), why: 'best YouTube match for the request', tier: 'youtube' };
  }

  async function resolve(trackId, { fresh = false } = {}) {
    const track = catalogue.getTrack(trackId);
    if (!track) return unavailable('unavailable');
    if (track.playbackType !== 'none') {
      if (!isPlayable(track)) return unavailable(track.playbackAvailability === 'available' ? 'unavailable' : track.playbackAvailability);
      if (!allowed(track)) return unavailable('youtube_disabled');
      const alternates = (queryAlternates.get(track.id) ?? []).filter(usable(track.id));
      if (isFailed(track.id, track.id)) {
        // The song itself would not play: its next ranked upload, if there is one.
        return alternates.length ? { status: 'resolved', source: alternates[0], why: 'next upload', alternates: alternates.slice(1) } : unavailable('not_embeddable');
      }
      return { status: 'resolved', source: track, why: null, alternates };
    }
    // "Try again": forget a remembered answer and look again (failed sources stay excluded).
    if (fresh) dispatch(streamsActions.forgetResolution(trackId));
    const key = `${trackId}|${[...(failed.get(trackId) ?? [])].join(',')}`;
    if (!inFlight.has(key)) {
      inFlight.set(
        key,
        resolveMetadataSong(track).finally(() => inFlight.delete(key)),
      );
    }
    return inFlight.get(key);
  }

  /**
   * These sources would not play for this song (YouTube refused the embed, the file failed):
   * forget the remembered answer and never pick them for it again this session.
   */
  function markFailed(trackId, sourceIds = []) {
    if (!trackId || !sourceIds.length) return;
    const set = failed.get(trackId) ?? new Set();
    sourceIds.filter(Boolean).forEach((id) => set.add(id));
    failed.set(trackId, set);
    if (failed.size > 500) failed.delete(failed.keys().next().value);
    if (getState().streams.resolutions[trackId]) dispatch(streamsActions.forgetResolution(trackId));
  }

  return { resolve, resolveQuery, registerSources, markFailed };
}
