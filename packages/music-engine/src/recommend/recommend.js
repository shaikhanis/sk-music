import { seededRandom } from '@sk/shared';

const overlap = (a = [], b = []) => a.filter((x) => b.includes(x)).length;

/** Similarity between two tracks from shared credits and editorial tags. */
export function trackSimilarity(a, b) {
  if (!a || !b || a.id === b.id) return 0;
  let score = 0;
  score += overlap(a.artistIds, b.artistIds) * 4;
  score += overlap(a.composerIds, b.composerIds) * 3;
  score += overlap(a.moods, b.moods) * 2;
  score += overlap(a.genres, b.genres);
  if (a.language && a.language === b.language) score += 2;
  if (a.decade && a.decade === b.decade) score += 1.5;
  score -= Math.abs((a.energy ?? 3) - (b.energy ?? 3)) * 0.5;
  return score;
}

export function createRecommender(catalogue) {
  const all = () => catalogue.allTracks();

  function similarTracks(trackId, limit = 12) {
    const seed = catalogue.getTrack(trackId);
    if (!seed) return [];
    return all()
      .map((t) => ({ id: t.id, score: trackSimilarity(seed, t) + t.popularity / 100 }))
      .filter((r) => r.score > 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => r.id);
  }

  /** Artist radio: the artist's tracks interleaved with similar artists' tracks. */
  function artistRadio(artistId, limit = 25) {
    const artist = catalogue.getArtist(artistId);
    if (!artist) return [];
    const own = [...artist.trackIds, ...artist.composedTrackIds].filter((id, i, arr) => arr.indexOf(id) === i);
    const similarPool = [...artist.similarIds, ...artist.collaboratorIds]
      .flatMap((id) => catalogue.getArtist(id)?.trackIds ?? [])
      .filter((id) => !own.includes(id))
      .filter((id, i, arr) => arr.indexOf(id) === i);
    const result = [];
    let i = 0;
    while (result.length < limit && (i < own.length || i < similarPool.length)) {
      if (own[i]) result.push(own[i]);
      if (similarPool[i] && i % 2 === 0) result.push(similarPool[i]);
      i += 1;
    }
    return result.slice(0, limit);
  }

  /**
   * Smart Mood Engine. Explicit choices only — never inferred about the listener.
   * @param {{mood?: string, language?: string, energy?: number, era?: string, minutes?: number}} options
   */
  function moodMix({ mood, language, energy = 3, era = 'any', minutes = 30 } = {}) {
    const eraMatch = (t) => {
      if (era === 'any') return true;
      if (era === 'classic') return t.year && t.year < 1980;
      if (era === 'nostalgia') return t.year && t.year >= 1980 && t.year < 2010;
      if (era === 'modern') return t.year && t.year >= 2010;
      return true;
    };
    const languageMatch = (t) => !language || language === 'any' || (language === 'international' ? t.region === 'global' : t.language === language);
    const scored = all()
      .filter((t) => !mood || t.moods.includes(mood))
      .filter(languageMatch)
      .filter(eraMatch)
      .map((t) => ({ t, score: t.popularity / 25 - Math.abs((t.energy ?? 3) - energy) * 1.5 }))
      .sort((a, b) => b.score - a.score);
    const target = minutes * 60;
    const picked = [];
    let total = 0;
    for (const { t } of scored) {
      if (total >= target) break;
      picked.push(t.id);
      total += t.durationSec;
    }
    return { trackIds: picked, durationSec: total, matched: scored.length };
  }

  /** Lesser-played tracks with strong editorial tags. */
  function hiddenGems(limit = 12) {
    return all()
      .filter((t) => t.popularity < 72)
      .sort((a, b) => a.popularity - b.popularity || a.title.localeCompare(b.title))
      .slice(0, limit)
      .map((t) => t.id);
  }

  /** Personal mixes from explicit likes, follows, preferences and (consented) history. */
  function madeForYou({ likedIds = [], historyIds = [], followedArtistIds = [], preferredLanguages = [] } = {}) {
    const signals = [...likedIds, ...historyIds].map((id) => catalogue.getTrack(id)).filter(Boolean);
    const artistCounts = new Map();
    for (const id of followedArtistIds) artistCounts.set(id, (artistCounts.get(id) ?? 0) + 3);
    for (const t of signals) for (const id of t.artistIds) artistCounts.set(id, (artistCounts.get(id) ?? 0) + 1);
    const topArtists = [...artistCounts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const seedArtists = topArtists.length ? topArtists.slice(0, 3) : ['arijit-singh', 'kishore-kumar', 'the-weeknd'];

    const mixes = seedArtists.map((artistId, index) => {
      const artist = catalogue.getArtist(artistId);
      return {
        id: `mix-${artistId}`,
        title: `${artist.name} Mix`,
        subtitle: `With ${catalogue.names(artist.similarIds.length ? artist.similarIds.slice(0, 2) : artist.collaboratorIds.slice(0, 2)).join(' & ') || 'kindred voices'}`,
        trackIds: artistRadio(artistId, 20),
        seed: `${artistId}-${index}`,
      };
    });

    const langs = preferredLanguages.length ? preferredLanguages : ['hindi'];
    const moodCounts = new Map();
    for (const t of signals) for (const m of t.moods) moodCounts.set(m, (moodCounts.get(m) ?? 0) + 1);
    const topMood = [...moodCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'romantic';
    mixes.push({
      id: `mix-mood-${topMood}`,
      title: 'Your Mood Mix',
      subtitle: `${topMood.replace('-', ' ')} picks in ${langs.join(', ')}`,
      trackIds: moodMix({ mood: topMood, language: langs.length === 1 ? langs[0] : 'any', minutes: 60 }).trackIds,
      seed: `mood-${topMood}`,
    });

    const rand = seededRandom(`discovery-${likedIds.length}-${historyIds.length}`);
    const gems = hiddenGems(30).sort(() => rand() - 0.5).slice(0, 15);
    mixes.push({ id: 'mix-discovery', title: 'Discovery Weekly', subtitle: 'Hidden gems you have not played yet', trackIds: gems, seed: 'discovery' });
    return mixes.filter((m) => m.trackIds.length > 0);
  }

  /** "Because you liked …" rows, from the most recent likes. */
  function becauseYouLiked(likedIds = [], rows = 2) {
    return likedIds
      .slice(-rows)
      .reverse()
      .map((id) => catalogue.getTrack(id))
      .filter(Boolean)
      .map((track) => ({ seedTrackId: track.id, trackIds: similarTracks(track.id, 10).filter((id) => !likedIds.includes(id)) }))
      .filter((row) => row.trackIds.length > 0);
  }

  /**
   * What to play when the queue runs out, so music keeps going until the listener stops it.
   * Songs like the last ones played (the latest counts most), leaning towards artists the
   * listener liked and away from songs and artists they skipped. Uses only what this listener
   * did, passed in by the caller; nothing is stored here.
   * @param {{recentIds?: string[], likedIds?: string[], skippedIds?: string[], avoidIds?: string[],
   *   canPlay?: (track: object) => boolean, limit?: number, seed?: string}} input
   * @returns {string[]} track ids, best first, with no artist twice in a row
   */
  function continueListening({ recentIds = [], likedIds = [], skippedIds = [], avoidIds = [], canPlay = () => true, limit = 10, seed = 'continue' } = {}) {
    const tracksOf = (ids) => ids.map((id) => catalogue.getTrack(id)).filter((t) => t?.artistIds?.length);
    const countArtists = (tracks) => {
      const counts = new Map();
      for (const t of tracks) for (const id of t.artistIds) counts.set(id, (counts.get(id) ?? 0) + 1);
      return counts;
    };
    const recent = tracksOf(recentIds.slice(-5)).reverse();
    const liked = tracksOf(likedIds);
    // A YouTube search result has no catalogue credits: lean on liked songs instead.
    const anchors = recent.length ? recent : liked.slice(-5).reverse();
    const likedArtists = countArtists(liked);
    const skippedArtists = countArtists(tracksOf(skippedIds));
    const avoid = new Set([...avoidIds, ...recentIds, ...skippedIds]);
    const rand = seededRandom(seed);

    const scored = all()
      .filter((t) => !avoid.has(t.id) && canPlay(t))
      .map((t) => {
        let score = anchors.reduce((sum, a, i) => sum + trackSimilarity(a, t) / (1 + i * 0.5), 0);
        for (const id of t.artistIds) score += Math.min(likedArtists.get(id) ?? 0, 3) * 0.8 - Math.min(skippedArtists.get(id) ?? 0, 3) * 2;
        score += (t.popularity ?? 50) / 40 + rand() * 0.75;
        return { t, score };
      })
      .sort((a, b) => b.score - a.score);

    const picked = [];
    const perArtist = new Map();
    let lastLead = recent[0]?.artistIds[0] ?? null;
    for (const { t } of scored) {
      if (picked.length >= limit) break;
      const lead = t.artistIds[0];
      if (lead === lastLead || (perArtist.get(lead) ?? 0) >= 2) continue;
      picked.push(t.id);
      perArtist.set(lead, (perArtist.get(lead) ?? 0) + 1);
      lastLead = lead;
    }
    return picked;
  }

  return { similarTracks, artistRadio, moodMix, hiddenGems, madeForYou, becauseYouLiked, continueListening };
}
