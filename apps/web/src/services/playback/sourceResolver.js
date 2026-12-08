import { isPlayable } from '@sk/api-contracts';
import { selectSource, sourceQuery } from '@sk/music-engine/playback/selectSource';
import { officialVideoFor } from '@sk/music-engine/playback/officialVideos';
import { streamsActions, RESOLUTION_TTL_MS } from '../../features/streams/streamsSlice.js';

/**
 * Finds an authorised playable version of a track.
 * - Provider tracks (YouTube/Jamendo) play as themselves when their rights allow it.
 * - Catalogue songs (metadata only) first try their curated official YouTube upload, checked
 *   again now (public, embeddable, and accepted by the same strict selector). Otherwise they are
 *   matched against provider search results; with no confident authorised match the answer is
 *   "unavailable".
 *   Nothing else is ever substituted.
 *
 * @returns {Promise<{status: 'resolved', source: object, why: string|null} | {status: 'unavailable', reason: string}>}
 */
// Answers that mean the curated video really is gone or blocked (anything else is a failed check).
const CURATED_GONE = new Set(['not_found', 'not_embeddable', 'invalid_id']);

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

export function createSourceResolver({ api, catalogue, getState, dispatch }) {
  const inFlight = new Map();

  const unavailable = (reason) => ({ status: 'unavailable', reason });
  const allowed = (source) => source.playbackType !== 'youtube_embed' || getState().settings.allowYouTube;

  function registerSources(tracks) {
    catalogue.registerExternalTracks(tracks);
    const known = tracks.filter((t) => catalogue.getTrack(t.id));
    if (known.length) dispatch(streamsActions.addTracks(known));
  }

  const songOf = (track) => ({
    title: track.title,
    artistNames: catalogue.names(track.artistIds),
    composerNames: catalogue.names(track.composerIds ?? []),
    language: track.language ?? null,
    movieTitle: track.movieId ? catalogue.getMovie(track.movieId)?.title ?? null : null,
    durationSec: track.durationSec,
  });

  function adoptSource(track, candidate, why) {
    registerSources([candidate]);
    const source = catalogue.getTrack(candidate.id);
    if (!source) return unavailable('unavailable');
    dispatch(streamsActions.setResolution({ trackId: track.id, status: 'resolved', sourceId: source.id, why }));
    return { status: 'resolved', source, why };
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

  async function resolveCatalogueSong(track) {
    const cached = getState().streams.resolutions[track.id];
    if (cached && Date.now() - cached.at < (RESOLUTION_TTL_MS[cached.status] ?? 0)) {
      const source = cached.sourceId ? catalogue.getTrack(cached.sourceId) : null;
      if (cached.status === 'resolved' && source && isPlayable(source)) {
        return allowed(source) ? { status: 'resolved', source, why: cached.why } : unavailable('youtube_disabled');
      }
      if (cached.status === 'unavailable' && cached.reason === 'no_authorized_match' && !officialVideoFor(track.id)) return unavailable(cached.reason);
    }

    const song = songOf(track);
    const youTubeAllowed = getState().settings.allowYouTube;
    if (youTubeAllowed) {
      const curated = await resolveCurated(track, song);
      if (curated) return curated;
    }

    const providers = await api.providers();
    const useYouTube = providers.youtube?.search;
    const useJamendo = providers.jamendo?.search;
    if (!useYouTube && !useJamendo) {
      if (!youTubeAllowed && officialVideoFor(track.id)) return unavailable('youtube_disabled');
      return unavailable(providers.error === 'network_error' ? 'network_error' : 'not_configured');
    }
    const q = sourceQuery(song);
    const [yt, jm] = await Promise.all([useYouTube ? api.searchYouTube(q, 8) : null, useJamendo ? api.searchJamendo(`${song.title} ${song.artistNames[0] ?? ''}`.trim(), 10) : null]);
    const responses = [yt, jm].filter(Boolean);
    const candidates = responses.flatMap((r) => (r.ok ? r.data : []));
    if (!candidates.length && responses.every((r) => !r.ok)) {
      const code = responses.map((r) => r.error?.code).find(Boolean);
      return unavailable(code === 'quota_exceeded' ? 'quota_exceeded' : code === 'provider_not_configured' ? 'not_configured' : 'network_error');
    }

    // Respect the listener's choice: without the YouTube player, only licensed audio counts.
    const usable = candidates.filter(allowed);
    const result = selectSource(song, usable);
    if (result.status === 'resolved') return adoptSource(track, result.source, result.why);
    const blockedByChoice = usable.length < candidates.length && selectSource(song, candidates).status === 'resolved';
    if (blockedByChoice) return unavailable('youtube_disabled');
    dispatch(streamsActions.setResolution({ trackId: track.id, status: 'unavailable', reason: 'no_authorized_match' }));
    return unavailable('no_authorized_match');
  }

  async function resolve(trackId) {
    const track = catalogue.getTrack(trackId);
    if (!track) return unavailable('unavailable');
    if (track.playbackType !== 'none') {
      if (!isPlayable(track)) return unavailable(track.playbackAvailability === 'available' ? 'unavailable' : track.playbackAvailability);
      return allowed(track) ? { status: 'resolved', source: track, why: null } : unavailable('youtube_disabled');
    }
    if (!inFlight.has(trackId)) {
      inFlight.set(
        trackId,
        resolveCatalogueSong(track).finally(() => inFlight.delete(trackId)),
      );
    }
    return inFlight.get(trackId);
  }

  return { resolve, registerSources };
}
