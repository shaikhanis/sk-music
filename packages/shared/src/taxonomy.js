/**
 * SK Music Universe — editorial taxonomy.
 * These lists drive navigation, collections, search parsing and the mood engine.
 * `icon` values are semantic names; each client maps them to its own icon set.
 */

export const MOODS = [
  { id: 'romantic', label: 'Romantic', hint: 'Love songs that stay with you', icon: 'heart', hue: 330, aliases: ['romance', 'love', 'pyaar', 'pyar', 'ishq', 'mohabbat', 'प्यार', 'रोमांटिक'] },
  { id: 'sad', label: 'Sad', hint: 'For the quiet, heavy evenings', icon: 'cloud-drizzle', hue: 215, aliases: ['sad', 'udaas', 'udas', 'dukhi', 'dard', 'उदास', 'दुखी'] },
  { id: 'happy', label: 'Happy', hint: 'Sunshine in four minutes', icon: 'sun', hue: 45, aliases: ['happy', 'khush', 'cheerful', 'joy', 'खुश'] },
  { id: 'heartbreak', label: 'Heartbreak', hint: 'When it hurts, sing louder', icon: 'heart-crack', hue: 350, aliases: ['heartbreak', 'breakup', 'broken', 'bewafa', 'dil toota'] },
  { id: 'motivation', label: 'Motivation', hint: 'Get up. Go again.', icon: 'flame', hue: 18, aliases: ['motivation', 'motivational', 'inspiring', 'josh', 'energetic', 'energy'] },
  { id: 'travel', label: 'Travel', hint: 'Windows down, road ahead', icon: 'route', hue: 175, aliases: ['travel', 'travelling', 'traveling', 'road trip', 'safar', 'journey', 'drive'] },
  { id: 'party', label: 'Party', hint: 'Turn it up, everyone dances', icon: 'party-popper', hue: 290, aliases: ['party', 'dance', 'masti', 'naach', 'wedding', 'shaadi'] },
  { id: 'workout', label: 'Workout', hint: 'Tempo for every rep', icon: 'dumbbell', hue: 0, aliases: ['workout', 'gym', 'exercise', 'running', 'run'] },
  { id: 'relax', label: 'Relax', hint: 'Slow down, breathe out', icon: 'armchair', hue: 160, aliases: ['relax', 'chill', 'calm', 'aaram', 'sukoon'] },
  { id: 'focus', label: 'Focus', hint: 'Deep work, no distractions', icon: 'target', hue: 200, aliases: ['focus', 'study', 'concentration', 'work', 'padhai'] },
  { id: 'rainy-day', label: 'Rainy Day', hint: 'Monsoon on the window', icon: 'cloud-rain', hue: 195, aliases: ['rain', 'rainy', 'monsoon', 'barish', 'baarish', 'sawan', 'बारिश'] },
  { id: 'late-night', label: 'Late Night', hint: 'After midnight, softly', icon: 'moon-star', hue: 255, aliases: ['late night', 'night', 'midnight', 'raat', 'raat ke'] },
  { id: 'devotional', label: 'Devotional', hint: 'Prayer, bhakti and sufi', icon: 'flower', hue: 32, aliases: ['devotional', 'bhakti', 'bhajan', 'prayer', 'spiritual', 'bhajans'] },
  { id: 'peaceful', label: 'Peaceful', hint: 'Still water, soft light', icon: 'leaf', hue: 140, aliases: ['peaceful', 'peace', 'shanti', 'soothing', 'beautiful', 'soft', 'शांत'] },
];

export const LANGUAGES = [
  { id: 'hindi', label: 'Hindi', script: 'हिन्दी', region: 'india', aliases: ['hindi', 'bollywood hindi', 'हिंदी', 'हिन्दी'] },
  { id: 'english', label: 'English', script: 'English', region: 'global', aliases: ['english', 'angrezi'] },
  { id: 'punjabi', label: 'Punjabi', script: 'ਪੰਜਾਬੀ', region: 'india', aliases: ['punjabi', 'panjabi'] },
  { id: 'marathi', label: 'Marathi', script: 'मराठी', region: 'india', aliases: ['marathi'] },
  { id: 'tamil', label: 'Tamil', script: 'தமிழ்', region: 'india', aliases: ['tamil'] },
  { id: 'telugu', label: 'Telugu', script: 'తెలుగు', region: 'india', aliases: ['telugu'] },
  { id: 'malayalam', label: 'Malayalam', script: 'മലയാളം', region: 'india', aliases: ['malayalam'] },
  { id: 'bengali', label: 'Bengali', script: 'বাংলা', region: 'india', aliases: ['bengali', 'bangla'] },
  { id: 'kannada', label: 'Kannada', script: 'ಕನ್ನಡ', region: 'india', aliases: ['kannada'] },
  { id: 'gujarati', label: 'Gujarati', script: 'ગુજરાતી', region: 'india', aliases: ['gujarati'] },
  { id: 'international', label: 'International', script: 'World', region: 'global', aliases: ['international', 'global', 'western', 'foreign'] },
];

export const GENRES = [
  { id: 'bollywood', label: 'Bollywood', aliases: ['bollywood', 'filmi', 'film songs', 'hindi film'] },
  { id: 'pop', label: 'Pop', aliases: ['pop'] },
  { id: 'rock', label: 'Rock', aliases: ['rock'] },
  { id: 'classical', label: 'Classical', aliases: ['classical', 'shastriya', 'raag', 'raga'] },
  { id: 'hip-hop', label: 'Hip-hop', aliases: ['hip-hop', 'hip hop', 'hiphop', 'rap'] },
  { id: 'jazz', label: 'Jazz', aliases: ['jazz'] },
  { id: 'edm', label: 'EDM', aliases: ['edm', 'electronic', 'dance music'] },
  { id: 'indie', label: 'Indie', aliases: ['indie', 'independent'] },
  { id: 'ghazal', label: 'Ghazal', aliases: ['ghazal', 'ghazals', 'gazal'] },
  { id: 'sufi', label: 'Sufi', aliases: ['sufi', 'qawwali'] },
  { id: 'folk', label: 'Folk', aliases: ['folk', 'lok geet', 'lavani', 'bhangra'] },
  { id: 'instrumental', label: 'Instrumental', aliases: ['instrumental', 'piano', 'score', 'no vocals'] },
];

export const DECADES = [
  { id: '1950s', start: 1950, label: '1950s Classics', short: '50s', tone: 'sepia', aliases: ['50s', 'fifties', '1950s'] },
  { id: '1960s', start: 1960, label: '1960s Golden Era', short: '60s', tone: 'gold', aliases: ['60s', 'sixties', '1960s'] },
  { id: '1970s', start: 1970, label: '1970s Retro Hits', short: '70s', tone: 'retro', aliases: ['70s', 'seventies', '1970s'] },
  { id: '1980s', start: 1980, label: '1980s Evergreen', short: '80s', tone: 'neon', aliases: ['80s', 'eighties', '1980s'] },
  { id: '1990s', start: 1990, label: '1990s Superhits', short: '90s', tone: 'cassette', aliases: ['90s', 'nineties', '1990s'] },
  { id: '2000s', start: 2000, label: '2000s Nostalgia', short: '2000s', tone: 'chrome', aliases: ['2000s', 'two thousands', 'noughties'] },
  { id: '2010s', start: 2010, label: '2010s Hits', short: '2010s', tone: 'gradient', aliases: ['2010s', 'twenty tens'] },
  { id: '2020s', start: 2020, label: '2020s Hits', short: '2020s', tone: 'aurora', aliases: ['2020s', 'latest', 'new'] },
];

export const ENERGY_LEVELS = [
  { value: 1, label: 'Calm' },
  { value: 2, label: 'Gentle' },
  { value: 3, label: 'Steady' },
  { value: 4, label: 'Lively' },
  { value: 5, label: 'Energetic' },
];

export const COLLECTION_KINDS = ['mood', 'language', 'genre', 'decade'];

const byId = (list) => Object.fromEntries(list.map((item) => [item.id, item]));
export const MOODS_BY_ID = byId(MOODS);
export const LANGUAGES_BY_ID = byId(LANGUAGES);
export const GENRES_BY_ID = byId(GENRES);
export const DECADES_BY_ID = byId(DECADES);

export const decadeOf = (year) => (Number.isFinite(year) ? `${Math.floor(year / 10) * 10}s` : null);

export function getTaxonomyItem(kind, id) {
  const map = { mood: MOODS_BY_ID, language: LANGUAGES_BY_ID, genre: GENRES_BY_ID, decade: DECADES_BY_ID }[kind];
  return map ? map[id] ?? null : null;
}
