/**
 * Non-soundtrack releases. Film soundtracks are generated from MOVIES by the indexer.
 * [id, title, year, type, artistIds]
 */
const ROWS = [
  ['fearless', 'Fearless', 2008, 'album', ['taylor-swift']],
  ['ts-1989', '1989', 2014, 'album', ['taylor-swift']],
  ['lover-ts', 'Lover', 2019, 'album', ['taylor-swift']],
  ['midnights', 'Midnights', 2022, 'album', ['taylor-swift']],
  ['multiply', 'x', 2014, 'album', ['ed-sheeran']],
  ['divide', '÷', 2017, 'album', ['ed-sheeran']],
  ['starboy-album', 'Starboy', 2016, 'album', ['the-weeknd']],
  ['after-hours', 'After Hours', 2020, 'album', ['the-weeknd']],
  ['parachutes', 'Parachutes', 2000, 'album', ['coldplay']],
  ['x-and-y', 'X&Y', 2005, 'album', ['coldplay']],
  ['viva-la-vida-album', 'Viva la Vida or Death and All His Friends', 2008, 'album', ['coldplay']],
  ['adele-21', '21', 2011, 'album', ['adele']],
  ['adele-25', '25', 2015, 'album', ['adele']],
  ['future-nostalgia', 'Future Nostalgia', 2020, 'album', ['dua-lipa']],
  ['time-out', 'Time Out', 1959, 'album', ['dave-brubeck-quartet']],
  ['it-might-as-well-be-swing', 'It Might as Well Be Swing', 1964, 'album', ['frank-sinatra']],
  ['true-avicii', 'True', 2013, 'album', ['avicii']],
  ['nothing-but-the-beat', 'Nothing but the Beat', 2011, 'album', ['david-guetta']],
  ['a-night-at-the-opera', 'A Night at the Opera', 1975, 'album', ['queen']],
  ['hotel-california-album', 'Hotel California', 1976, 'album', ['eagles']],
  ['eye-of-the-tiger-album', 'Eye of the Tiger', 1982, 'album', ['survivor']],
  ['una-mattina', 'Una Mattina', 2004, 'album', ['ludovico-einaudi']],
  ['in-a-time-lapse', 'In a Time Lapse', 2013, 'album', ['ludovico-einaudi']],
  ['cold-mess-ep', 'cold/mess', 2018, 'ep', ['prateek-kuhad']],
  ['aalas-ka-pedh', 'Aalas Ka Pedh', 2015, 'album', ['the-local-train']],
  ['goat-album', 'G.O.A.T.', 2020, 'album', ['diljit-dosanjh']],
  ['tunak-album', 'Tunak Tunak Tun', 1998, 'album', ['daler-mehndi']],
  ['sangam-nfak', 'Sangam', 1996, 'album', ['nusrat-fateh-ali-khan']],
  ['kailasa-album', 'Kailasa', 2006, 'album', ['kailash-kher']],
  ['pal-kk', 'Pal', 1999, 'album', ['kk']],
];

export const ALBUMS = ROWS.map(([id, title, year, type, artistIds]) => ({ id, title, year, type, artistIds }));
