import { validateTrack } from '@sk/api-contracts';
import { decadeOf, LANGUAGES_BY_ID, normalize, slugify } from '@sk/shared';
import { unpackArtwork, unpackTrackMedia } from './mediaPack.js';

const MOVIE_ALIASES = {
  ddlj: ['ddlj'],
  kkhh: ['kkhh'],
  k3g: ['k3g', 'kabhi khushi kabhi gham'],
  znmd: ['znmd'],
  yjhd: ['yjhd'],
  adhm: ['adhm'],
  qsqt: ['qsqt'],
  apkgk: ['apkgk'],
  'ram-leela': ['ram leela', 'ramleela'],
  'mughal-e-azam': ['mughal e azam', 'mughal-e-azam'],
};

const pushUnique = (list, value) => {
  if (value && !list.includes(value)) list.push(value);
};

const countInto = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

const topKeys = (map, limit, exclude) =>
  [...map.entries()]
    .filter(([key]) => key !== exclude)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);

/**
 * Builds an in-memory, relationship-aware catalogue from provider-normalised data.
 * Relationships (artist ↔ movie ↔ album ↔ composer ↔ lyricist) are derived from track
 * credits, so pages never disagree with the underlying tracks.
 */
export function createCatalogue({ provider, people, tracks, movies, albums, featuredArtists, playlists, media = null }) {
  // Real artwork, previews and photos from scripts/enrich-catalogue.mjs (Apple and Wikipedia).
  const trackMedia = media?.tracks ?? {};
  const movieArt = media?.movies ?? {};
  const artistPhotos = media?.artists ?? {};
  const movieMap = new Map();
  const albumMap = new Map();
  const artistMap = new Map();
  const externalMap = new Map();
  const trackMap = new Map();
  const playlistMap = new Map();

  for (const movie of movies) {
    movieMap.set(movie.id, {
      ...movie,
      albumId: `${movie.id}-ost`,
      aliases: MOVIE_ALIASES[movie.id] ?? [],
      artwork: unpackArtwork(movieArt[movie.id]), // official soundtrack cover (Apple), or null
      trackIds: [],
      composerIds: [],
      singerIds: [],
      lyricistIds: [],
      relatedMovieIds: [],
    });
    albumMap.set(`${movie.id}-ost`, {
      id: `${movie.id}-ost`,
      title: movie.title,
      year: movie.year,
      type: 'soundtrack',
      artistIds: [],
      movieId: movie.id,
      language: movie.language,
      trackIds: [],
    });
  }

  for (const album of albums) {
    albumMap.set(album.id, { ...album, movieId: null, language: null, trackIds: [] });
  }

  const featuredById = Object.fromEntries(featuredArtists.map((a) => [a.id, a]));
  for (const [id, name] of Object.entries(people)) {
    const featured = featuredById[id];
    artistMap.set(id, {
      id,
      name,
      featured: Boolean(featured),
      kind: featured?.kind ?? null,
      origin: featured?.origin ?? null,
      note: featured?.note ?? null,
      similarIds: (featured?.similar ?? []).filter((sid) => sid in people),
      photo: typeof artistPhotos[id] === 'string' && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(artistPhotos[id]) ? artistPhotos[id] : null,
      trackIds: [],
      composedTrackIds: [],
      writtenTrackIds: [],
      movieIds: [],
      albumIds: [],
      languages: [],
      genres: [],
      collaboratorIds: [],
      years: [],
    });
  }

  for (const raw of tracks) {
    const albumId = raw.albumId ?? (raw.movieId ? `${raw.movieId}-ost` : null);
    const track = {
      ...raw,
      provider: provider.id,
      providerTrackId: raw.id,
      albumId,
      decade: decadeOf(raw.year),
      artist: raw.artistIds.map((id) => artistMap.get(id)?.name).filter(Boolean).join(', ') || 'Unknown artist',
      album: null, // filled in below once the album or soundtrack is known
      // Official cover art matched in Apple's catalogue, or null (SK then draws its own cover).
      artwork: unpackTrackMedia(trackMedia[raw.id])?.artwork ?? null,
      // Apple's 30-second preview of the SAME recording, used only when no full-length source exists.
      preview: unpackTrackMedia(trackMedia[raw.id])?.preview ?? null,
      appleUrl: unpackTrackMedia(trackMedia[raw.id])?.appleUrl ?? null,
      duration: raw.durationSec,
      playbackType: 'none',
      playbackAvailability: 'requires_resolution',
      streamUrl: null,
      rights: {
        streaming: false,
        download: false,
        commercialUse: false,
        license: 'Metadata only — no audio rights are held by SK',
        licenseUrl: null,
        attribution: `${provider.name} · editorial metadata`,
        sourceUrl: null,
      },
    };
    trackMap.set(track.id, track);

    const album = albumId ? albumMap.get(albumId) : null;
    if (albumId && !album) throw new Error(`Track ${track.id} references unknown album ${albumId}`);
    if (album) {
      album.trackIds.push(track.id);
      track.album = album.title;
      if (!album.language) album.language = track.language;
      if (album.type === 'soundtrack') track.composerIds.forEach((id) => pushUnique(album.artistIds, id));
    }

    const movie = track.movieId ? movieMap.get(track.movieId) : null;
    if (track.movieId && !movie) throw new Error(`Track ${track.id} references unknown movie ${track.movieId}`);
    if (movie) {
      movie.trackIds.push(track.id);
      track.composerIds.forEach((id) => pushUnique(movie.composerIds, id));
      track.artistIds.forEach((id) => pushUnique(movie.singerIds, id));
      track.lyricistIds.forEach((id) => pushUnique(movie.lyricistIds, id));
    }

    const credit = (ids, field) => {
      for (const id of ids) {
        const artist = artistMap.get(id);
        if (!artist) throw new Error(`Track ${track.id} references unknown person ${id}`);
        pushUnique(artist[field], track.id);
        pushUnique(artist.movieIds, track.movieId);
        pushUnique(artist.albumIds, albumId);
        pushUnique(artist.languages, track.language);
        track.genres.forEach((g) => pushUnique(artist.genres, g));
        if (track.year) pushUnique(artist.years, track.year);
      }
    };
    credit(track.artistIds, 'trackIds');
    credit(track.composerIds, 'composedTrackIds');
    credit(track.lyricistIds, 'writtenTrackIds');
  }

  for (const [id, album] of albumMap) {
    if (album.trackIds.length === 0) {
      albumMap.delete(id);
      continue;
    }
    album.artwork = (album.movieId ? movieMap.get(album.movieId)?.artwork : null) ?? album.trackIds.map((tid) => trackMap.get(tid)?.artwork).find(Boolean) ?? null;
  }

  // Collaborators: people who most often share credits with this artist.
  for (const artist of artistMap.values()) {
    const counts = new Map();
    const related = [...artist.trackIds, ...artist.composedTrackIds, ...artist.writtenTrackIds];
    for (const trackId of related) {
      const track = trackMap.get(trackId);
      [...track.artistIds, ...track.composerIds, ...track.lyricistIds].forEach((id) => countInto(counts, id));
    }
    artist.collaboratorIds = topKeys(counts, 8, artist.id);
    artist.years.sort((a, b) => a - b);
    artist.trackIds.sort((a, b) => trackMap.get(b).popularity - trackMap.get(a).popularity);
  }

  // Related movies: shared composers, cast, director, language and era.
  const movieList = [...movieMap.values()];
  for (const movie of movieList) {
    const scored = movieList
      .filter((other) => other.id !== movie.id && other.trackIds.length > 0)
      .map((other) => {
        let score = 0;
        score += other.composerIds.filter((id) => movie.composerIds.includes(id)).length * 3;
        score += other.singerIds.filter((id) => movie.singerIds.includes(id)).length;
        score += other.cast.filter((name) => movie.cast.includes(name)).length * 2;
        if (other.director === movie.director) score += 3;
        if (other.language === movie.language) score += 1;
        if (decadeOf(other.year) === decadeOf(movie.year)) score += 1;
        return { id: other.id, score };
      })
      .filter((item) => item.score >= 3)
      .sort((a, b) => b.score - a.score);
    movie.relatedMovieIds = scored.slice(0, 8).map((item) => item.id);
    movie.trackIds.sort((a, b) => trackMap.get(b).popularity - trackMap.get(a).popularity);
  }

  for (const playlist of playlists) {
    playlistMap.set(playlist.id, {
      ...playlist,
      curator: 'SK Editorial',
      editorial: true,
      trackIds: playlist.trackIds.filter((id) => trackMap.has(id)),
    });
  }

  const byPopularity = (a, b) => b.popularity - a.popularity;

  const catalogue = {
    provider,
    // Provider tracks (YouTube, Jamendo) resolve by id everywhere, but never join editorial
    // lists, search, collections or stats, which describe the curated catalogue only.
    getTrack: (id) => trackMap.get(id) ?? externalMap.get(id) ?? null,
    getTracks: (ids = []) => ids.map((id) => trackMap.get(id) ?? externalMap.get(id)).filter(Boolean),
    isExternal: (id) => externalMap.has(id),
    /** Registers validated provider tracks so queues, likes and playlists can hold them. */
    registerExternalTracks(list = []) {
      const added = [];
      for (const t of list) {
        if (!t?.id || trackMap.has(t.id)) continue;
        const track = {
          composerIds: [],
          lyricistIds: [],
          albumId: null,
          movieId: null,
          language: null,
          genres: [],
          moods: [],
          year: null,
          popularity: 0,
          ...t,
          decade: decadeOf(t.year ?? null),
          external: true,
        };
        if (validateTrack(track).length) continue;
        externalMap.set(track.id, Object.freeze(track));
        added.push(track.id);
      }
      return added;
    },
    getArtist: (id) => artistMap.get(id) ?? null,
    getArtists: (ids = []) => ids.map((id) => artistMap.get(id)).filter(Boolean),
    getMovie: (id) => movieMap.get(id) ?? null,
    getMovies: (ids = []) => ids.map((id) => movieMap.get(id)).filter(Boolean),
    getAlbum: (id) => albumMap.get(id) ?? null,
    getPlaylist: (id) => playlistMap.get(id) ?? null,
    allTracks: () => [...trackMap.values()],
    allMovies: () => movieList.filter((m) => m.trackIds.length > 0),
    /** Heroes and heroines: the cast of the catalogue's films, with the songs from those films. */
    allActors() {
      const byId = new Map();
      for (const m of movieList) {
        if (!m.trackIds.length) continue;
        for (const name of m.cast ?? []) {
          const id = slugify(name);
          const actor = byId.get(id) ?? { id, name, movieIds: [], trackIds: [] };
          actor.movieIds.push(m.id);
          actor.trackIds.push(...m.trackIds.filter((t) => !actor.trackIds.includes(t)));
          byId.set(id, actor);
        }
      }
      return [...byId.values()].sort((a, b) => b.trackIds.length - a.trackIds.length || a.name.localeCompare(b.name));
    },
    getActor(id) {
      return catalogue.allActors().find((a) => a.id === id) ?? null;
    },
    /** Hindi film songs released in one year, most popular first ("Bollywood best of 2013"). */
    yearTracks(year, { language = 'hindi' } = {}) {
      return [...trackMap.values()].filter((t) => t.year === year && (!language || t.language === language)).sort(byPopularity);
    },
    allAlbums: () => [...albumMap.values()],
    allPlaylists: () => [...playlistMap.values()],
    /** Performers with at least one track, featured first. */
    allArtists: ({ featuredOnly = false } = {}) =>
      [...artistMap.values()]
        .filter((a) => (featuredOnly ? a.featured : a.trackIds.length > 0 || a.featured))
        .sort((a, b) => Number(b.featured) - Number(a.featured) || b.trackIds.length - a.trackIds.length),
    names: (ids = []) => ids.map((id) => artistMap.get(id)?.name).filter(Boolean),
    /** Tracks for a taxonomy collection. */
    collectionTracks(kind, id) {
      const all = [...trackMap.values()];
      let result = [];
      if (kind === 'mood') result = all.filter((t) => t.moods.includes(id));
      else if (kind === 'genre') result = all.filter((t) => t.genres.includes(id));
      else if (kind === 'decade') result = all.filter((t) => t.decade === id);
      else if (kind === 'language') {
        result = id === 'international'
          ? all.filter((t) => t.region === 'global')
          : all.filter((t) => t.language === id);
      }
      return result.sort(byPopularity);
    },
    /** Movies for a decade or language filter (used by Movie Universe). */
    moviesWhere({ decade, language } = {}) {
      return movieList
        .filter((m) => m.trackIds.length > 0)
        .filter((m) => !decade || decadeOf(m.year) === decade)
        .filter((m) => !language || m.language === language)
        .sort((a, b) => b.year - a.year);
    },
    languageLabel: (id) => (id ? LANGUAGES_BY_ID[id]?.label ?? id : 'Instrumental'),
    normalizedTitle: (track) => normalize(track.title.replace(/\(.*?\)/g, '')),
    stats() {
      const all = [...trackMap.values()];
      return {
        tracks: all.length,
        artists: [...artistMap.values()].filter((a) => a.trackIds.length > 0).length,
        people: artistMap.size,
        movies: movieList.filter((m) => m.trackIds.length > 0).length,
        albums: albumMap.size,
        playlists: playlistMap.size,
        languages: new Set(all.map((t) => t.language).filter(Boolean)).size,
        missingComposer: all.filter((t) => t.composerIds.length === 0).map((t) => t.id),
        missingLyricist: all.filter((t) => t.lyricistIds.length === 0 && !t.genres.includes('instrumental')).map((t) => t.id),
        missingYear: all.filter((t) => !t.year).map((t) => t.id),
      };
    },
  };
  return catalogue;
}
