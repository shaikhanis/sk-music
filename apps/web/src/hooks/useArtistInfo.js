import { useEffect, useState } from 'react';
import { discoverApi } from '../services/streams/streamsApi.js';

let biosPromise = null;
/** Wikipedia articles for catalogue artists, generated ahead of time and loaded only when needed. */
const loadBios = () => (biosPromise ??= import('@sk/music-engine/catalogue/artistBios').then((m) => m.ARTIST_BIOS).catch(() => ({})));

/**
 * Artist article and photo credit. Catalogue artists use the pre-generated Wikipedia data; any other
 * artist is looked up live through SK's /api/discover/artist-info (Wikipedia, free photos only).
 * @returns {{status: 'loading'|'ready'|'none', info: object|null}}
 */
export function useArtistInfo({ artistId = null, name = null }) {
  const [state, setState] = useState({ key: null, status: 'loading', info: null });
  const key = artistId ? `id:${artistId}` : name ? `name:${name}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const done = (info) => live && setState({ key, status: info ? 'ready' : 'none', info: info ?? null });
    if (artistId) {
      loadBios().then((bios) => {
        const own = bios[artistId];
        if (own || !name) done(own ?? null);
        else discoverApi.artistInfo(name).then((res) => done(res.ok ? res.data.info : null));
      });
    } else {
      discoverApi.artistInfo(name).then((res) => done(res.ok ? res.data.info : null));
    }
    return () => {
      live = false;
    };
  }, [key, artistId, name]);

  return state.key === key ? state : { status: key ? 'loading' : 'none', info: null };
}
