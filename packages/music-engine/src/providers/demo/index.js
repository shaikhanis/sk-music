import { ALBUMS } from './data/albums.js';
import { FEATURED_ARTISTS } from './data/artists.js';
import { MOVIES } from './data/movies.js';
import { PEOPLE } from './data/people.js';
import { EDITORIAL_PLAYLISTS } from './data/playlists.js';
import { RAW_TRACKS } from './data/tracks.js';

/** Raw, provider-shaped data for the SK demo catalogue. */
export function loadDemoCatalogueSource() {
  return {
    people: PEOPLE,
    tracks: RAW_TRACKS,
    movies: MOVIES,
    albums: ALBUMS,
    featuredArtists: FEATURED_ARTISTS,
    playlists: EDITORIAL_PLAYLISTS,
  };
}
