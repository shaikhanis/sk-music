/**
 * Editorial discovery shelves. SK's editors choose WHICH artists or searches a shelf draws on;
 * the songs themselves are live results from Apple's catalogue, so every song is real and current.
 * The UI labels these shelves "Editorial · from Apple's catalogue".
 *
 * sort: 'recent' = newest releases first; 'mixed' = the terms' results interleaved.
 * by:   'artist' = the term is an artist name (Apple's artistTerm); 'any' = free text.
 * keep: optional album filter (regex source) and drop (regex source) to keep a shelf on topic.
 */
export const SHELVES = {
  // India
  'bollywood-new': { title: 'New in Bollywood', subtitle: 'Latest releases from the biggest voices', region: 'indian', country: 'IN', by: 'artist', sort: 'recent', terms: ['Arijit Singh', 'Shreya Ghoshal', 'Jubin Nautiyal'] },
  'bollywood-romance': { title: 'Bollywood romance', subtitle: 'Love songs from film soundtracks', region: 'indian', country: 'IN', by: 'any', sort: 'mixed', terms: ['romantic bollywood', 'pyaar bollywood'] },
  'retro-bollywood': { title: 'Golden era classics', subtitle: 'Kishore, Lata and Rafi', region: 'indian', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Kishore Kumar', 'Lata Mangeshkar', 'Mohammed Rafi'] },
  'nineties-bollywood': { title: '90s Bollywood', subtitle: 'The cassette years', region: 'indian', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Kumar Sanu', 'Udit Narayan', 'Alka Yagnik'] },
  'punjabi-new': { title: 'Punjabi releases', subtitle: 'New from Punjab’s biggest names', region: 'regional', language: 'punjabi', country: 'IN', by: 'artist', sort: 'recent', terms: ['Diljit Dosanjh', 'Karan Aujla', 'AP Dhillon'] },
  marathi: { title: 'Marathi', subtitle: 'Film songs and folk energy', region: 'regional', language: 'marathi', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Ajay-Atul', 'Avadhoot Gupte'] },
  tamil: { title: 'Tamil', subtitle: 'Kollywood hits', region: 'regional', language: 'tamil', country: 'IN', by: 'artist', sort: 'recent', terms: ['Anirudh Ravichander', 'Sid Sriram'] },
  telugu: { title: 'Telugu', subtitle: 'Tollywood hits', region: 'regional', language: 'telugu', country: 'IN', by: 'artist', sort: 'recent', terms: ['Devi Sri Prasad', 'Thaman S'] },
  malayalam: { title: 'Malayalam', subtitle: 'From Mollywood', region: 'regional', language: 'malayalam', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Sushin Shyam', 'K. S. Chithra'] },
  kannada: { title: 'Kannada', subtitle: 'Sandalwood songs', region: 'regional', language: 'kannada', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Vijay Prakash', 'Arjun Janya'] },
  bengali: { title: 'Bengali', subtitle: 'Songs from Bengal', region: 'regional', language: 'bengali', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Anupam Roy', 'Rupam Islam'] },
  gujarati: { title: 'Gujarati', subtitle: 'Garba to film songs', region: 'regional', language: 'gujarati', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Kinjal Dave', 'Aditya Gadhvi'] },
  bhojpuri: { title: 'Bhojpuri', subtitle: 'Popular Bhojpuri songs', region: 'regional', language: 'bhojpuri', country: 'IN', by: 'artist', sort: 'recent', terms: ['Pawan Singh', 'Khesari Lal Yadav'] },
  // Pakistan
  'coke-studio-pakistan': { title: 'Coke Studio Pakistan', subtitle: 'Sessions from every season', region: 'pakistani', country: 'IN', by: 'any', sort: 'mixed', terms: ['Coke Studio Season', 'Coke Studio Pakistan'], keep: 'coke studio', drop: 'bharat|africa|india|tanzania|kenya|explorer' },
  'pakistani-pop': { title: 'Pakistani pop', subtitle: 'Atif, Ali Zafar, Asim Azhar and more', region: 'pakistani', country: 'IN', by: 'artist', sort: 'recent', terms: ['Atif Aslam', 'Ali Zafar', 'Asim Azhar'] },
  'pakistani-new-wave': { title: 'New Pakistani artists', subtitle: 'The independent new wave', region: 'pakistani', country: 'IN', by: 'artist', sort: 'recent', terms: ['Hasan Raheem', 'Talal Qureshi', 'Abdul Hannan'] },
  'sufi-qawwali': { title: 'Sufi and qawwali', subtitle: 'Nusrat, Rahat and Abida', region: 'pakistani', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Nusrat Fateh Ali Khan', 'Rahat Fateh Ali Khan', 'Abida Parveen'] },
  'pakistani-classics': { title: 'Pakistani classics', subtitle: 'Noor Jehan, Mehdi Hassan, Nazia Hassan', region: 'pakistani', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Noor Jehan', 'Mehdi Hassan', 'Nazia Hassan'] },
  'pakistani-rock': { title: 'Pakistani rock', subtitle: 'Junoon, Vital Signs, Noori', region: 'pakistani', country: 'IN', by: 'artist', sort: 'mixed', terms: ['Junoon', 'Vital Signs', 'Noori'] },
  psl: { title: 'PSL anthems', subtitle: 'Pakistan Super League songs', region: 'pakistani', country: 'IN', by: 'any', sort: 'recent', terms: ['PSL anthem', 'Pakistan Super League'], keep: 'psl|super league', keepIn: 'title' },
  // International
  'global-pop': { title: 'Global pop', subtitle: 'New from international stars', region: 'international', country: 'US', by: 'artist', sort: 'recent', terms: ['Taylor Swift', 'Dua Lipa', 'The Weeknd'] },
  'hollywood-scores': { title: 'Hollywood soundtracks', subtitle: 'Film scores and themes', region: 'international', country: 'US', by: 'artist', sort: 'mixed', terms: ['Hans Zimmer', 'John Williams', 'Ludwig Göransson'] },
  rock: { title: 'Rock', subtitle: 'Anthems and guitars', region: 'international', country: 'US', by: 'artist', sort: 'mixed', terms: ['Coldplay', 'Imagine Dragons', 'Linkin Park'] },
  'hip-hop': { title: 'Hip-hop', subtitle: 'Rap from everywhere', region: 'international', country: 'US', by: 'artist', sort: 'recent', terms: ['Kendrick Lamar', 'Drake', 'Divine'] },
  rnb: { title: 'R&B', subtitle: 'Smooth and soulful', region: 'international', country: 'US', by: 'artist', sort: 'mixed', terms: ['SZA', 'Daniel Caesar', 'H.E.R.'] },
  electronic: { title: 'Electronic', subtitle: 'Dance and electronic', region: 'international', country: 'US', by: 'artist', sort: 'mixed', terms: ['Calvin Harris', 'Avicii', 'Martin Garrix'] },
  classical: { title: 'Classical and piano', subtitle: 'Calm, focused, timeless', region: 'international', country: 'US', by: 'artist', sort: 'mixed', terms: ['Ludovico Einaudi', 'Yo-Yo Ma', 'Lang Lang'] },
};

export const SHELF_IDS = Object.keys(SHELVES);

/** Which shelves each region page shows, in order. */
export const REGION_PAGES = {
  indian: { title: 'Indian Music', subtitle: 'Bollywood, classics and India’s new releases', shelves: ['bollywood-new', 'bollywood-romance', 'nineties-bollywood', 'retro-bollywood', 'punjabi-new', 'marathi', 'tamil', 'telugu'] },
  pakistani: { title: 'Pakistani Music', subtitle: 'Coke Studio, pop, sufi, rock and the new wave', shelves: ['coke-studio-pakistan', 'pakistani-pop', 'pakistani-new-wave', 'sufi-qawwali', 'pakistani-classics', 'pakistani-rock', 'psl'] },
  regional: { title: 'Regional Music', subtitle: 'Songs in India’s many languages', shelves: ['punjabi-new', 'marathi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'gujarati', 'bhojpuri'] },
  international: { title: 'International', subtitle: 'Pop, rock, hip-hop, soundtracks and more', shelves: ['global-pop', 'hollywood-scores', 'rock', 'hip-hop', 'rnb', 'electronic', 'classical'] },
  new: { title: 'New Releases', subtitle: 'The newest songs from artists across SK', shelves: ['bollywood-new', 'punjabi-new', 'pakistani-pop', 'pakistani-new-wave', 'tamil', 'telugu', 'global-pop', 'hip-hop'] },
};

const time = (t) => (t.releaseDate ? Date.parse(t.releaseDate) || 0 : t.year ? Date.UTC(t.year, 0, 1) : 0);

/**
 * Combines the per-term result lists of a shelf into one list (pure; used by the server).
 * @param {object} shelf
 * @param {object[][]} lists normalised songs, one list per term
 */
export function assembleShelf(shelf, lists, { limit = 24 } = {}) {
  const keep = shelf.keep ? new RegExp(shelf.keep, 'i') : null;
  const drop = shelf.drop ? new RegExp(shelf.drop, 'i') : null;
  const field = (t) => (shelf.keepIn === 'title' ? `${t.title} ${t.album ?? ''}` : t.album ?? '');
  const squash = (v = '') => v.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
  // Artist shelves keep only songs actually credited to that artist (not titles that mention the name).
  const byArtist = (t, i) => shelf.by !== 'artist' || squash(t.artist).includes(squash(shelf.terms[i]));
  const filtered = lists.map((list, i) =>
    list.filter((t) => byArtist(t, i) && (!keep || keep.test(field(t))) && (!drop || !drop.test(`${t.album ?? ''} ${t.title}`))),
  );
  let merged;
  if (shelf.sort === 'recent') {
    merged = filtered.flat().sort((a, b) => time(b) - time(a));
  } else {
    merged = [];
    const longest = Math.max(0, ...filtered.map((l) => l.length));
    for (let i = 0; i < longest; i += 1) for (const list of filtered) if (list[i]) merged.push(list[i]);
  }
  const seen = new Set();
  const out = [];
  for (const t of merged) {
    const key = `${t.title.toLowerCase().replace(/\s*\(.*?\)/g, '')}|${t.artist.toLowerCase().slice(0, 20)}`;
    if (seen.has(t.id) || seen.has(key)) continue;
    seen.add(t.id);
    seen.add(key);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}
