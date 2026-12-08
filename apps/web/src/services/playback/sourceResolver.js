import { isPlayable } from '@sk/api-contracts';
import { selectSource, sourceQuery } from '@sk/music-engine/playback/selectSource';
import { officialVideoFor } from '@sk/music-engine/playback/officialVideos';
import { previewSource } from '@sk/music-engine/providers/itunes';
import { streamsActions, RESOLUTION_TTL_MS } from '../../features/streams/streamsSlice.js';

/**
 * Finds an authorised playable version of a track.
 * - Provider tracks (YouTube/Jamendo) play as themselves when their rights allow it.
 * - Songs that are metadata only (the SK catalogue, Apple search results) are resolved in order:
 *     1. the curated official YouTube upload, checked again now (public, embeddable, official);
 *     2. the official video that Wikidata records for the song, checked through YouTube's oEmbed
 *        and the strict matcher (no API key needed);
 *     3. a confident match among authorised provider search results (official YouTube with
 *        YOUTUBE_API_KEY, Jamendo with JAMENDO_CLIENT_ID);
 *     4. Apple's 30-second preview of the SAME recording, always labelled as a preview. It is
 *        OFFERED, not played: the listener sees "Full song playback unavailable. Play 30-second
 *        preview?" unless they accepted previews for that song or turned on automatic previews.
 *   With "background-friendly audio" on, the preview (an audio file that keeps playing with the
 *   screen off) is tried first, because the listener asked for it.
 *   Nothing else is ever substituted: with none of these, the answer is "unavailable".
 *
 * @returns {Promise<{status: 'resolved', source: object, why: string|null}
 *   | {status: 'unavailable', reason: string}
 *   | {status: 'unavailable', reason: 'preview_offer', fullReason: string, preview: object, why: string}>}
 */
// Answers that mean the curated video really is gone or blocked (anything else is a failed check).
const CURATED_GONE = new Set(['not_found', 'not_embeddable', 'invalid_id']);

export const PREVIEW_WHY = {
  preferred: 'a 30-second preview (an audio file, so it keeps playing with the screen off)',
  not_configured: 'a 30-second preview: no full-length provider is connected to this site yet',
  no_authorized_match: 'a 30-second preview: no authorised full-length version was found',
  youtube_disabled: 'a 30-second preview: the full song is only on YouTube, which is turned off in Settings',
  quota_exceeded: 'a 30-second preview: today’s YouTube search quota is used up',
  network_error: 'a 30-second preview: the full-length provider could not be reached',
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

export function createSourceResolver({ api, catalogue, getState, dispatch }) {
  const inFlight = new Map();
  // Songs whose preview the listener chose to hear this session ("Play 30-second preview").
  const acceptedPreviews = new Set();

  const unavailable = (reason) => ({ status: 'unavailable', reason });
  const allowed = (source) => source.playbackType !== 'youtube_embed' || getState().settings.allowYouTube;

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

  function adoptSource(track, candidate, why) {
    registerSources([candidate]);
    const source = catalogue.getTrack(candidate.id);
    if (!source) return unavailable('unavailable');
    dispatch(streamsActions.setResolution({ trackId: track.id, status: 'resolved', sourceId: source.id, why }));
    return { status: 'resolved', source, why };
  }

  /** Apple's preview of this exact recording (not cached: a full version may appear later). */
  function previewFor(track, reason) {
    if (getState().settings.allowPreviews === false) return null; // the listener turned previews off
    const candidate = previewSource(track);
    if (!candidate) return null;
    catalogue.registerExternalTracks([candidate]);
    const source = catalogue.getTrack(candidate.id);
    if (!source || !isPlayable(source)) return null;
    return { status: 'resolved', source, why: PREVIEW_WHY[reason] ?? PREVIEW_WHY.no_authorized_match };
  }

  /** No full-length source: offer the preview (or play it, if the listener already said yes). */
  function orPreview(track, reason) {
    const preview = previewFor(track, reason);
    if (!preview) return unavailable(reason);
    if (getState().settings.autoPreview || acceptedPreviews.has(track.id)) return preview;
    return { status: 'unavailable', reason: 'preview_offer', fullReason: reason, preview: preview.source, why: preview.why };
  }

  /**
   * The official video Wikidata records for this title, if oEmbed says it is public and
   * embeddable and the strict matcher accepts its channel and title. No API key needed.
   */
  async function resolveKnownOfficial(track, song) {
    if (typeof api.officialYouTube !== 'function') return null;
    const res = await api.officialYouTube(song.title).catch(() => null);
    if (!res?.ok || !Array.isArray(res.data) || !res.data.length) return null;
    const result = selectSource(song, res.data);
    return result.status === 'resolved' ? adoptSource(track, result.source, result.why) : null;
  }

  /**
   * The curated official upload, if it is still public, embeddable and official. No API key needed.
   * When the check itself cannot run right now (offline, rate limited, YouTube busy), the upload
   * verified when it was curated is used as is: YouTube's own player reports a removed video.
   */
  async function resolveCurated(track, song) {
    const videoId = officialVideoFor(track.id);
    if (!videoId || typeof api.lookupYouTube !== 'function') return null;
    const res = await api.lookupYouTube(videoId).catch(() => null);
    if (res?.ok && res.data) {
      const result = selectSource(song, [res.data]);
      return result.status === 'resolved' ? adoptSource(track, result.source, result.why) : null;
    }
    if (CURATED_GONE.has(res?.error?.code)) return null;
    return adoptSource(track, curatedSource(videoId, song), 'the official upload chosen for this song');
  }

  async function resolveMetadataSong(track) {
    const { settings } = getState();
    if (settings.preferBackgroundAudio) {
      const preview = previewFor(track, 'preferred');
      if (preview) return preview;
    }

    const cached = getState().streams.resolutions[track.id];
    if (cached && Date.now() - cached.at < (RESOLUTION_TTL_MS[cached.status] ?? 0)) {
      const source = cached.sourceId ? catalogue.getTrack(cached.sourceId) : null;
      if (cached.status === 'resolved' && source && isPlayable(source)) {
        return allowed(source) ? { status: 'resolved', source, why: cached.why } : orPreview(track, 'youtube_disabled');
      }
      if (cached.status === 'unavailable' && cached.reason === 'no_authorized_match' && !officialVideoFor(track.id)) return orPreview(track, cached.reason);
    }

    const song = songOf(track);
    const youTubeAllowed = settings.allowYouTube;
    if (youTubeAllowed) {
      const curated = await resolveCurated(track, song);
      if (curated) return curated;
      const known = await resolveKnownOfficial(track, song);
      if (known) return known;
    }

    const providers = await api.providers();
    const useYouTube = providers.youtube?.search;
    const useJamendo = providers.jamendo?.search;
    if (!useYouTube && !useJamendo) {
      if (!youTubeAllowed && officialVideoFor(track.id)) return orPreview(track, 'youtube_disabled');
      return orPreview(track, providers.error === 'network_error' ? 'network_error' : 'not_configured');
    }
    const q = sourceQuery(song);
    const [yt, jm] = await Promise.all([useYouTube ? api.searchYouTube(q, 8) : null, useJamendo ? api.searchJamendo(`${song.title} ${song.artistNames[0] ?? ''}`.trim(), 10) : null]);
    const responses = [yt, jm].filter(Boolean);
    const candidates = responses.flatMap((r) => (r.ok ? r.data : []));
    if (!candidates.length && responses.every((r) => !r.ok)) {
      const code = responses.map((r) => r.error?.code).find(Boolean);
      return orPreview(track, code === 'quota_exceeded' ? 'quota_exceeded' : code === 'provider_not_configured' ? 'not_configured' : 'network_error');
    }

    // Respect the listener's choice: without the YouTube player, only licensed audio counts.
    const usable = candidates.filter(allowed);
    const result = selectSource(song, usable);
    if (result.status === 'resolved') return adoptSource(track, result.source, result.why);
    const blockedByChoice = usable.length < candidates.length && selectSource(song, candidates).status === 'resolved';
    if (blockedByChoice) return orPreview(track, 'youtube_disabled');
    dispatch(streamsActions.setResolution({ trackId: track.id, status: 'unavailable', reason: 'no_authorized_match' }));
    return orPreview(track, 'no_authorized_match');
  }

  async function resolve(trackId) {
    const track = catalogue.getTrack(trackId);
    if (!track) return unavailable('unavailable');
    if (track.playbackType !== 'none') {
      if (!isPlayable(track)) return unavailable(track.playbackAvailability === 'available' ? 'unavailable' : track.playbackAvailability);
      return allowed(track) ? { status: 'resolved', source: track, why: null } : unavailable('youtube_disabled');
    }
    const { preferBackgroundAudio, allowPreviews, autoPreview } = getState().settings;
    const previewMode = allowPreviews === false ? 'no-preview' : autoPreview || acceptedPreviews.has(trackId) ? 'preview' : 'offer';
    const key = `${trackId}|${preferBackgroundAudio ? 'audio' : 'full'}|${previewMode}`;
    if (!inFlight.has(key)) {
      inFlight.set(
        key,
        resolveMetadataSong(track).finally(() => inFlight.delete(key)),
      );
    }
    return inFlight.get(key);
  }

  /** The listener chose "Play 30-second preview" for this song. */
  const acceptPreview = (trackId) => acceptedPreviews.add(trackId);

  return { resolve, registerSources, acceptPreview };
}
