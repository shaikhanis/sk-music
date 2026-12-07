import { isPlayable } from '@sk/api-contracts';
import { selectSource, sourceQuery } from '@sk/music-engine/playback/selectSource';
import { streamsActions, RESOLUTION_TTL_MS } from '../../features/streams/streamsSlice.js';

/**
 * Finds an authorised playable version of a track.
 * - Provider tracks (YouTube/Jamendo) play as themselves when their rights allow it.
 * - Catalogue songs (metadata only) are matched against provider search results by the
 *   strict selector; with no confident authorised match the answer is "unavailable".
 *   Nothing else is ever substituted.
 *
 * @returns {Promise<{status: 'resolved', source: object, why: string|null} | {status: 'unavailable', reason: string}>}
 */
export function createSourceResolver({ api, catalogue, getState, dispatch }) {
  const inFlight = new Map();

  const unavailable = (reason) => ({ status: 'unavailable', reason });
  const allowed = (source) => source.playbackType !== 'youtube_embed' || getState().settings.allowYouTube;

  function registerSources(tracks) {
    catalogue.registerExternalTracks(tracks);
    const known = tracks.filter((t) => catalogue.getTrack(t.id));
    if (known.length) dispatch(streamsActions.addTracks(known));
  }

  async function resolveCatalogueSong(track) {
    const cached = getState().streams.resolutions[track.id];
    if (cached && Date.now() - cached.at < (RESOLUTION_TTL_MS[cached.status] ?? 0)) {
      const source = cached.sourceId ? catalogue.getTrack(cached.sourceId) : null;
      if (cached.status === 'resolved' && source && isPlayable(source)) {
        return allowed(source) ? { status: 'resolved', source, why: cached.why } : unavailable('youtube_disabled');
      }
      if (cached.status === 'unavailable' && cached.reason === 'no_authorized_match') return unavailable(cached.reason);
    }

    const providers = await api.providers();
    const useYouTube = providers.youtube?.search;
    const useJamendo = providers.jamendo?.search;
    if (!useYouTube && !useJamendo) return unavailable(providers.error === 'network_error' ? 'network_error' : 'not_configured');

    const song = {
      title: track.title,
      artistNames: catalogue.names(track.artistIds),
      movieTitle: track.movieId ? catalogue.getMovie(track.movieId)?.title ?? null : null,
      durationSec: track.durationSec,
    };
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
    if (result.status === 'resolved') {
      registerSources([result.source]);
      const source = catalogue.getTrack(result.source.id);
      if (!source) return unavailable('unavailable');
      dispatch(streamsActions.setResolution({ trackId: track.id, status: 'resolved', sourceId: source.id, why: result.why }));
      return { status: 'resolved', source, why: result.why };
    }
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
