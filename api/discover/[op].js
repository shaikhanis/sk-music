import { assembleShelf, SHELVES } from '@sk/music-engine/discover/shelves';
import { dedupeSongs } from '@sk/music-engine/providers/itunes';
import { cleanQuery, fail, handleError, intParam, ok, queryOf, rejectRequest, UpstreamError } from '../_lib/http.js';
import { archiveItem, archiveSearch, archiveShelf } from '../_lib/archive.js';
import { itunesChart, itunesLookup, itunesSearch } from '../_lib/itunes.js';
import { fetchArtistInfo } from '../_lib/wikipedia.js';

/**
 * Music discovery beyond the SK catalogue: one function, several read-only operations.
 *
 *   GET /api/discover/search?q=…&country=IN|PK|US|GB|AE&limit=1-50   songs, artists, albums
 *   GET /api/discover/shelf?id=<shelf id>                            an editorial shelf (see shelves.js)
 *   GET /api/discover/album?id=<Apple collection id>                 album and its songs
 *   GET /api/discover/artist?id=<Apple artist id>                    artist, albums, songs, Wikipedia
 *   GET /api/discover/artist-info?name=…                             Wikipedia article and free photo
 *   GET /api/discover/free-search?q=…&page=1-20                      Internet Archive netlabel releases
 *   GET /api/discover/free-shelf?id=<free shelf id>                  a curated shelf of those releases
 *   GET /api/discover/free-release?id=<archive.org identifier>       one release and its tracks
 *
 * Apple answers are metadata. Songs carry `playbackType: 'none'`; only Apple's labelled
 * 30-second preview or a separately resolved authorised source can ever play. Internet Archive
 * netlabel tracks are full-length direct audio under the Creative Commons licence each shows.
 */
const COUNTRIES = new Set(['IN', 'PK', 'US', 'GB', 'AE']);
const APPLE_ID = /^\d{1,12}$/;
const DAY = 86_400;

const countryOf = (params) => {
  const c = (params.get('country') ?? 'IN').toUpperCase();
  return COUNTRIES.has(c) ? c : 'IN';
};

/** Albums implied by a list of songs (keeps the number of Apple calls down). */
function albumsFromSongs(songs) {
  const byId = new Map();
  for (const s of songs) {
    const id = s.refs?.collectionId;
    if (!id || byId.has(id) || !s.album) continue;
    byId.set(id, { id, title: s.album, artist: s.artist, artistId: s.refs.artistId, artwork: s.artwork, year: s.year, movieTitle: s.movieTitle, isSingle: /\s-\s(single|ep)$/i.test(s.album) });
  }
  return [...byId.values()];
}

async function search(params) {
  const q = cleanQuery(params.get('q'));
  if (!q) throw new UpstreamError('invalid_query', 400, 'Provide a search text of 1–120 characters.');
  const country = countryOf(params);
  const limit = intParam(params.get('limit'), { min: 1, max: 50, fallback: 30 });
  const [songs, artists] = await Promise.all([
    itunesSearch({ term: q, entity: 'song', country, limit }),
    itunesSearch({ term: q, entity: 'artist', country, limit: 6 }).catch(() => ({ artists: [] })),
  ]);
  const list = dedupeSongs(songs.songs);
  return { query: q, country, songs: list, albums: albumsFromSongs(list).slice(0, 12), artists: artists.artists };
}

async function shelf(params) {
  const id = params.get('id') ?? '';
  const def = Object.hasOwn(SHELVES, id) ? SHELVES[id] : null;
  if (!def) throw new UpstreamError('not_found', 404, 'Unknown shelf.');
  if (def.chart) {
    const songs = await itunesChart({ country: def.chart, limit: 50 });
    return { id, title: def.title, subtitle: def.subtitle, source: 'chart', songs: songs.slice(0, 40) };
  }
  const lists = await Promise.all(
    def.terms.map((term) =>
      itunesSearch({ term, entity: 'song', country: def.country, limit: def.sort === 'recent' ? 40 : 20, attribute: def.by === 'artist' ? 'artistTerm' : null })
        .then((r) => r.songs)
        .catch(() => []),
    ),
  );
  const songs = assembleShelf(def, lists);
  if (!songs.length && lists.every((l) => !l.length)) throw new UpstreamError('upstream_error', 502, 'Apple’s catalogue did not answer.');
  return { id, title: def.title, subtitle: def.subtitle, source: 'editorial', songs };
}

async function album(params) {
  const id = params.get('id') ?? '';
  if (!APPLE_ID.test(id)) throw new UpstreamError('invalid_id', 400, 'Invalid album id.');
  const country = countryOf(params);
  const res = await itunesLookup({ id, entity: 'song', country, limit: 200 });
  const info = res.albums[0];
  if (!info) throw new UpstreamError('not_found', 404, 'Album not found.');
  return { album: info, songs: res.songs };
}

async function artist(params) {
  const id = params.get('id') ?? '';
  if (!APPLE_ID.test(id)) throw new UpstreamError('invalid_id', 400, 'Invalid artist id.');
  const country = countryOf(params);
  const [albums, songs] = await Promise.all([
    itunesLookup({ id, entity: 'album', country, limit: 60, sort: 'recent' }),
    itunesLookup({ id, entity: 'song', country, limit: 60 }),
  ]);
  const who = albums.artists[0] ?? songs.artists[0];
  if (!who) throw new UpstreamError('not_found', 404, 'Artist not found.');
  const info = await fetchArtistInfo(who.name).catch(() => null);
  // Lookup also returns compilations by other album artists; keep this artist's own releases.
  const sortedAlbums = albums.albums.filter((a) => !a.artistId || a.artistId === who.id).sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
  return {
    artist: who,
    info,
    albums: sortedAlbums.filter((a) => !a.isSingle).slice(0, 30),
    singles: sortedAlbums.filter((a) => a.isSingle).slice(0, 30),
    songs: dedupeSongs(songs.songs).slice(0, 50),
  };
}

async function artistInfo(params) {
  const name = cleanQuery(params.get('name'));
  if (!name) throw new UpstreamError('invalid_query', 400, 'Provide an artist name.');
  return { info: await fetchArtistInfo(name) };
}

async function freeSearch(params) {
  const q = cleanQuery(params.get('q'));
  if (!q) throw new UpstreamError('invalid_query', 400, 'Provide a search text of 1–120 characters.');
  const page = intParam(params.get('page'), { min: 1, max: 20, fallback: 1 });
  return { query: q, ...(await archiveSearch({ words: q, rows: 12, page })) };
}

const freeShelf = (params) => archiveShelf(params.get('id') ?? '');
const freeRelease = (params) => archiveItem(params.get('id') ?? '');

const OPS = { search, shelf, album, artist, 'artist-info': artistInfo, 'free-search': freeSearch, 'free-shelf': freeShelf, 'free-release': freeRelease };

export default async function handler(req, res) {
  if (rejectRequest(req, res)) return;
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  const op = pathname.split('/').filter(Boolean).pop();
  const run = Object.hasOwn(OPS, op) ? OPS[op] : null;
  if (!run) return fail(res, 404, 'not_found', 'Unknown discovery operation.');
  try {
    const data = await run(queryOf(req));
    const cacheSeconds = op === 'search' || op === 'free-search' ? DAY / 4 : op === 'shelf' && data.source === 'chart' ? 3 * 3600 : DAY / 2;
    return ok(res, data, { cacheSeconds });
  } catch (err) {
    return handleError(res, err);
  }
}
