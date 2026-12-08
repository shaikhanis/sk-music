import { useCallback, useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { hasDevanagari, transliterate } from '@sk/music-engine';
import { createDialogue } from '@sk/music-engine/assistant/dialogue';
import { REGION_PAGES, SHELVES } from '@sk/music-engine/discover/shelves';
import { validateCommand } from '@sk/api-contracts';
import { MOODS_BY_ID, normalize } from '@sk/shared';
import { assistantActions } from './assistantSlice.js';
import { playerActions } from '../player/playerSlice.js';
import { libraryActions } from '../library/librarySlice.js';
import { engine, catalogue } from '../../services/engine.js';
import { getPosition, playRequest, previousOrRestart, registerStreamTracks, seek, stopPlayback } from '../../services/playback/playbackService.js';
import { FUZZY } from '@sk/music-engine/assistant/fuzzy';
import { navigateTo } from '../../services/navigation.js';
import { discoverApi } from '../../services/streams/streamsApi.js';
import { speak, stopSpeaking } from '../../services/voice/speech.js';
import { handsFree } from '../../services/voice/handsFree.js';
import { api } from '../../services/api/client.js';

/** Which interpreter the server runs ('openai' | 'rules'), checked once per page load. */
const serverAi = { provider: null, checking: null };
function checkServerAi() {
  serverAi.checking ??= api('/ai/status', { token: null, noRetry: true })
    .then((s) => {
      serverAi.provider = s.provider;
    })
    .catch(() => {
      serverAi.provider = 'unavailable';
    });
  return serverAi.checking;
}

/** What SK says when no catalogue knows a song and YouTube could not be asked. */
const YOUTUBE_FALLBACK_REPLY = {
  not_configured: 'I couldn’t find that in SK’s catalogues. To find any song on YouTube, the site owner needs to add a free YOUTUBE_API_KEY (pasted YouTube links still work).',
  quota_low: 'I’ve used today’s free YouTube searches. Songs found before still play; new searches work again tomorrow.',
  quota_exceeded: 'I’ve used today’s free YouTube searches. Songs found before still play; new searches work again tomorrow.',
  rate_limited: 'That’s a lot of new searches at once. Give me a minute and ask again.',
  youtube_disabled: 'That song is only on YouTube, and the YouTube player is turned off in Settings.',
  no_authorized_match: null,
  network_error: 'I couldn’t reach YouTube just now. Try again in a moment.',
};

/** Pages SK can open by voice. */
const PAGE_PATHS = { home: '/', search: '/search', explore: '/explore', library: '/library', playlists: '/library/playlists', liked: '/library/liked', history: '/library/history', settings: '/settings', actors: '/actors', free: '/free', assistant: '/assistant' };

/** One conversation per tab: what SK asked last and which list it showed. */
export const dialogue = createDialogue();

/**
 * Makes a command usable by the local catalogue: Hindi (Devanagari) names in a search query are
 * transliterated, and if the Devanagari sentence was not understood, its transliteration is tried.
 */
export function localise(command, text) {
  if (!hasDevanagari(text)) return command;
  if (command.intent === 'unknown') {
    const alt = engine.parseCommand(transliterate(text));
    if (alt.intent !== 'unknown') return { ...alt, language: command.language };
  }
  if (command.params?.query && hasDevanagari(command.params.query)) return { ...command, params: { ...command.params, query: transliterate(command.params.query) } };
  return command;
}

const HELP = [
  '“Hey SK, Kesariya chalao”',
  '“Play Atif Aslam”',
  '“Forward 30 seconds”',
  '“Play it again”',
  '“Who sings this?”',
  '“Next song by the same singer”',
  '“Play Kesariya next”',
  '“Open settings”',
  '“Play the second one”',
  '“Find new Pakistani songs”',
  '“Top songs in India”',
  '“Mood thoda sad hai”',
  '“Kuch sad sunao”',
  '“What is playing?”',
  '“Add it to favourites”',
  '“Play my favourites”',
  '“Add this song to Road Trip”',
  '“Recommend something”',
  '“Play something like this”',
  '“Create a playlist”',
  '“Volume kam karo”',
  '“Next song”, “Pause”, “Stop”',
];

/** Kinds of music SK fills from live shelves rather than its own catalogue. */
const SHELF_WORDS = [
  [/\b(trending|top songs|top 50|top 40|charts?|chart toppers|viral|what'?s popular)\b/u, 'chart'],
  [/\b(korean|k ?pop)\b/u, 'k-pop'],
  [/\b(japanese|j ?pop|anime)\b/u, 'j-pop'],
  [/\b(arabic|arab)\b/u, 'arabic'],
  [/\b(latin|spanish|reggaeton)\b/u, 'latin'],
  [/\b(indie|independent)\b/u, 'indian-indie'],
];
const FREE_WORDS = /\b(lo ?fi|lofi|free music|free songs|creative commons|netlabel)\b/u;
const CHART_FOR = { IN: 'top-india', PK: 'top-india', AE: 'top-uae', GB: 'top-uk', US: 'top-us' };
const shelfWordIn = (q) => SHELF_WORDS.find(([re]) => re.test(q))?.[1] ?? null;

/** What SK offers when the listener says how they feel (each option is a play request). */
const MOOD_OPTIONS = {
  sad: {
    en: 'Samajh gaya. Would you like some emotional Bollywood songs, or something peaceful?',
    hi: 'Samajh gaya. Emotional Bollywood gaane sunenge, ya kuch shaant?',
    options: [
      { label: 'Emotional Bollywood', query: 'sad' },
      { label: 'Peaceful music', query: 'peaceful' },
      { label: 'Ghazals', query: 'ghazal' },
    ],
  },
  heartbreak: {
    en: 'I’m sorry. Songs that understand heartbreak, or something calm to help you breathe?',
    hi: 'Main samajh sakta hoon. Dil toote gaane, ya kuch sukoon wala?',
    options: [
      { label: 'Heartbreak songs', query: 'heartbreak' },
      { label: 'Peaceful music', query: 'peaceful' },
      { label: 'Ghazals', query: 'ghazal' },
    ],
  },
  happy: {
    en: 'Love that! Something to dance to, or feel-good songs?',
    hi: 'Badhiya! Naachne wale gaane, ya feel-good songs?',
    options: [
      { label: 'Dance songs', query: 'party' },
      { label: 'Feel-good songs', query: 'happy' },
      { label: 'Top songs today', shelf: 'chart' },
    ],
  },
  relax: {
    en: 'Let’s slow things down. Soft Bollywood, instrumentals, or free lo-fi?',
    hi: 'Chaliye, thoda aaram. Soft Bollywood, instrumental, ya free lo-fi?',
    options: [
      { label: 'Soft Bollywood', query: 'peaceful' },
      { label: 'Instrumentals', query: 'instrumental' },
      { label: 'Free lo-fi (full length)', free: 'free-lofi' },
    ],
  },
  romantic: {
    en: 'Nice. New Bollywood romance, old classics, or ghazals?',
    hi: 'Wah. Naya Bollywood romance, purane classics, ya ghazals?',
    options: [
      { label: 'Bollywood romance', query: 'romantic' },
      { label: 'Old classics', query: 'romantic old' },
      { label: 'Ghazals', query: 'ghazal' },
    ],
  },
  party: {
    en: 'Let’s go! Bollywood party songs, Punjabi, or English pop?',
    hi: 'Chalo party! Bollywood, Punjabi, ya English pop?',
    options: [
      { label: 'Bollywood party', query: 'party' },
      { label: 'Punjabi', query: 'punjabi' },
      { label: 'English pop', query: 'party english' },
    ],
  },
};
function moodOptions(mood) {
  if (MOOD_OPTIONS[mood]) return MOOD_OPTIONS[mood];
  const label = MOODS_BY_ID[mood]?.label ?? 'Peaceful';
  return {
    en: `Got it. ${label} songs, old classics, or something peaceful?`,
    hi: `Theek hai. ${label} gaane, purane classics, ya kuch shaant?`,
    options: [
      { label: `${label} songs`, query: mood },
      { label: 'Old classics', query: `${mood} old` },
      { label: 'Something peaceful', query: 'peaceful' },
    ],
  };
}

/** Friendly replies; Hinglish when the listener speaks Hinglish or Hindi. */
const say = (language, en, hi) => (language === 'en' ? en : hi ?? en);
const PAKISTANI = /\b(pakistani|pakistan|coke studio|psl|urdu)\b/u;
const artistNamesOf = (track) => (track.artistIds?.length ? catalogue.names(track.artistIds).join(', ') : track.artist) || 'Unknown artist';
const primaryArtist = (track) => (track.artistIds?.length ? catalogue.names(track.artistIds)[0] : String(track.artist ?? '').split(/\s*(?:,|&)\s*/)[0]);
const squash = (s) => normalize(s).replace(/\s+/g, '');

/** Songs from Apple's catalogue for a search, registered so the player can queue them. */
async function onlineSongs(query, { country = 'IN', sort = 'relevance', artistName = null, limit = 25 } = {}) {
  const res = await discoverApi.search(query, { country, limit: 40 });
  if (!res.ok) return { ok: false, ids: [], error: res.error };
  let songs = res.data.songs;
  if (artistName) songs = songs.filter((s) => squash(s.artist).includes(squash(artistName)));
  if (sort === 'recent') songs = [...songs].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
  return { ok: true, ids: registerStreamTracks(songs.slice(0, limit)), artists: res.data.artists ?? [] };
}

/** Songs from editorial shelves (live Apple results), merged. */
async function shelfSongs(shelfIds, { limit = 30 } = {}) {
  const results = await Promise.all(shelfIds.map((id) => discoverApi.shelf(id)));
  const songs = results.flatMap((r) => (r.ok ? r.data.songs : []));
  return { ok: results.some((r) => r.ok), ids: registerStreamTracks(songs).slice(0, limit) };
}

/**
 * Full-length free songs from a curated Internet Archive shelf: the first release on the shelf
 * that has playable tracks.
 */
async function freeShelfSongs(shelfId) {
  const shelf = await discoverApi.freeShelf(shelfId);
  if (!shelf.ok) return { ok: false, ids: [] };
  for (const item of shelf.data.items.slice(0, 3)) {
    const rel = await discoverApi.freeRelease(item.id);
    if (rel.ok && rel.data.tracks.length) return { ok: true, ids: registerStreamTracks(rel.data.tracks), release: rel.data.item };
  }
  return { ok: true, ids: [] };
}

function shelvesFor(region, text, sort) {
  if (region === 'pakistani') return sort === 'recent' ? ['pakistani-new-wave', 'pakistani-pop'] : ['coke-studio-pakistan', 'pakistani-pop'];
  if (region === 'regional') {
    const lang = ['punjabi', 'marathi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'gujarati', 'bhojpuri'].find((l) => text.includes(l));
    return [lang === 'punjabi' ? 'punjabi-new' : lang ?? 'punjabi-new'];
  }
  if (region === 'international') return ['global-pop'];
  if (region === 'indian') return sort === 'recent' ? ['bollywood-new'] : ['bollywood-romance', 'nineties-bollywood'];
  return REGION_PAGES.new.shelves.slice(0, 2);
}

/**
 * Executes validated SK commands in a conversation. Every intent maps to a fixed, pre-written
 * action: the assistant (rules or server AI) cannot run arbitrary code, only these handlers.
 * Songs from outside the catalogue are real Apple results; SK never invents a song or a link.
 */
export function useAssistant() {
  const dispatch = useDispatch();
  const store = useStore();

  /** Adds SK's reply to the conversation, and says it aloud when the request was spoken. */
  const reply = useCallback(
    (text, { voice = false, expectsAnswer = false, ...extra } = {}) => {
      dispatch(assistantActions.addMessage({ role: 'sk', text, ...extra }));
      const { speakReplies, voiceLanguage } = store.getState().settings;
      if (voice && speakReplies) speak(text, { lang: voiceLanguage });
      if (expectsAnswer) handsFree.expectReply();
    },
    [dispatch, store],
  );

  const playIds = useCallback(
    (trackIds, label, { language = 'en', voice = false, startIndex = 0, intro = null, meta = {} } = {}) => {
      const ids = trackIds.filter((id) => catalogue.getTrack(id));
      if (!ids.length) return reply('I couldn’t find songs I can play for that.', { voice, ...meta });
      dispatch(playerActions.playTracks({ trackIds: ids, startIndex, context: { type: 'assistant', id: label, label } }));
      dialogue.setResults(ids);
      const first = catalogue.getTrack(ids[startIndex] ?? ids[0]);
      const lead = intro ?? say(language, `Playing ${label}.`, `Chaliye, ${label}.`);
      return reply(`${lead} Starting with “${first.title}” by ${primaryArtist(first)}.`, { voice, trackIds: ids.slice(0, 5), numbered: true, ...meta });
    },
    [dispatch, reply],
  );

  useEffect(() => {
    checkServerAi();
  }, []);

  /** Plays an artist with the listener's chosen mood and order (catalogue first, then Apple's catalogue). */
  const playArtist = useCallback(
    async ({ artist, mood, sort }, { language, voice, meta }) => {
      const { discoveryCountry } = store.getState().settings;
      let ids = [];
      if (artist.id) {
        const own = catalogue
          .getTracks(catalogue.getArtist(artist.id)?.trackIds ?? [])
          .filter((t) => !mood || t.moods.includes(mood))
          .sort((a, b) => (sort === 'recent' ? (b.year ?? 0) - (a.year ?? 0) : b.popularity - a.popularity));
        ids = own.map((t) => t.id);
      }
      let note = '';
      if (ids.length < 8) {
        dispatch(assistantActions.setStatus('thinking'));
        const online = await onlineSongs(artist.name, { country: discoveryCountry, sort: sort === 'recent' ? 'recent' : 'relevance', artistName: artist.name }).finally(() =>
          dispatch(assistantActions.setStatus('idle')),
        );
        if (online.ok && online.ids.length) {
          ids = [...ids, ...online.ids.filter((id) => !ids.includes(id))];
          if (mood) note = ` Songs from Apple’s catalogue carry no mood tags, so after the ${MOODS_BY_ID[mood].label.toLowerCase()} ones I’ve added ${artist.name}’s ${sort === 'recent' ? 'latest' : 'best-known'} songs.`;
        }
      }
      if (!ids.length) return reply(`I couldn’t find songs by ${artist.name} that I can play right now.`, { voice, ...meta });
      const what = [sort === 'recent' ? 'latest' : 'popular', mood ? MOODS_BY_ID[mood].label.toLowerCase() : null].filter(Boolean).join(' ');
      return playIds(ids.slice(0, 30), `${artist.name} — ${what} songs`, { language, voice, meta, intro: `Here are ${artist.name}’s ${what} songs.${note}` });
    },
    [dispatch, playIds, reply, store],
  );

  const createPlaylistFrom = useCallback(
    async (theme, text, { voice, meta }) => {
      const result = engine.resolvePlay(theme || 'something');
      let trackIds = result.kind === 'play' ? result.trackIds.slice(0, 20) : result.kind === 'clarify' ? result.options : [];
      if (trackIds.length < 5 && theme) {
        const online = await onlineSongs(theme, { country: store.getState().settings.discoveryCountry, limit: 20 });
        trackIds = [...trackIds, ...online.ids].slice(0, 25);
      }
      if (!trackIds.length) return reply('I could not find songs for that playlist. Try a mood, a singer or a decade.', { voice, ...meta });
      const name = theme ? `${theme.replace(/\b\w/g, (c) => c.toUpperCase())} by SK` : 'My SK Mix';
      const action = libraryActions.createPlaylist({ name: name.slice(0, 80), description: `Created by SK from “${text.slice(0, 80)}”.`, trackIds });
      dispatch(action);
      dialogue.setResults(trackIds);
      return reply(`Created “${action.payload.name}” with ${trackIds.length} songs. Say “play my playlist” to start it.`, {
        voice,
        ...meta,
        link: { to: `/playlist/${action.payload.id}`, label: 'Open playlist' },
      });
    },
    [dispatch, reply, store],
  );

  /** Plays a live shelf ("korean", "trending") or a free full-length shelf ("free-lofi"). */
  const playShelf = useCallback(
    async (kind, ctx) => {
      const { voice, meta } = ctx;
      dispatch(assistantActions.setStatus('thinking'));
      try {
        if (kind.startsWith('free-')) {
          const free = await freeShelfSongs(kind);
          if (!free.ids.length) return reply(free.ok ? 'I couldn’t find free songs for that right now.' : 'I couldn’t reach the Internet Archive just now. Try again in a moment.', { voice, ...meta });
          return playIds(free.ids, `“${free.release.title}”`, {
            ...ctx,
            intro: `Here’s a free, full-length release: “${free.release.title}” by ${free.release.artist}, shared under ${free.release.license} on the Internet Archive.`,
          });
        }
        const country = store.getState().settings.discoveryCountry ?? 'IN';
        const id = kind === 'chart' ? CHART_FOR[country] ?? 'top-india' : kind;
        const def = SHELVES[id];
        const found = await shelfSongs([id]);
        if (!found.ids.length) return reply(found.ok ? 'There’s nothing on that shelf right now.' : 'I couldn’t reach the online music catalogue just now. Try again in a moment.', { voice, ...meta });
        const note = kind === 'chart' && country === 'PK' ? ' Apple publishes no chart for Pakistan, so this is India’s.' : '';
        return playIds(found.ids, def.title, { ...ctx, intro: `${def.title}, ${def.chart ? 'from the iTunes Store chart' : 'from Apple’s catalogue'}.${note}` });
      } finally {
        dispatch(assistantActions.setStatus('idle'));
      }
    },
    [dispatch, playIds, reply, store],
  );

  /** Plays one of the options SK offered (after "mood thoda sad hai"). */
  const playOption = useCallback(
    (option, ctx) => {
      if (option.free) return playShelf(option.free, ctx);
      if (option.shelf) return playShelf(option.shelf, ctx);
      const result = engine.resolvePlay(option.query);
      if (result.kind === 'play') return playIds(result.trackIds, option.label.toLowerCase(), ctx);
      return reply('I couldn’t find songs for that just now. Try naming a singer.', { voice: ctx.voice, ...ctx.meta });
    },
    [playIds, playShelf, reply],
  );

  /** Adds the playing song to one of the listener's playlists. */
  const addCurrentTo = useCallback(
    (playlist, track, { voice, meta }) => {
      const link = { to: `/playlist/${playlist.id}`, label: 'Open playlist' };
      if (playlist.trackIds.includes(track.id)) return reply(`“${track.title}” is already in “${playlist.name}”.`, { voice, ...meta, link });
      dispatch(libraryActions.addTracksToPlaylist({ id: playlist.id, trackIds: [track.id] }));
      return reply(`Added “${track.title}” to “${playlist.name}”.`, { voice, ...meta, link });
    },
    [dispatch, reply],
  );

  /** Plays what a name (heard, perhaps misheard) points to: a song, singer, film or actor. */
  const playTarget = useCallback(
    (target, ctx) => {
      if (target.kind === 'track') {
        const similar = engine.recommend.similarTracks(target.id, 14);
        return playIds([target.id, ...similar], `“${target.name}”`, ctx);
      }
      if (target.kind === 'movie') return playIds(catalogue.getMovie(target.id)?.trackIds ?? [], `songs from ${target.name}`, ctx);
      if (target.kind === 'actor') return playIds(catalogue.getActor(target.id)?.trackIds ?? [], `${target.name}’s film songs`, ctx);
      const result = engine.resolvePlay(target.name);
      return result.kind === 'play' ? playIds(result.trackIds, result.label, ctx) : reply(`I couldn’t find songs for ${target.name}.`, { voice: ctx.voice, ...ctx.meta });
    },
    [playIds, reply],
  );

  /** Any song by name on YouTube, in this page's official player (ads may play). */
  const playFromYouTube = useCallback(
    async (q, ctx) => {
      dispatch(assistantActions.setStatus('thinking'));
      const result = await playRequest(q).finally(() => dispatch(assistantActions.setStatus('idle')));
      if (result.status === 'resolved') {
        const t = result.source;
        return reply(say(ctx.language, `Playing “${t.title}” from YouTube (official player; YouTube may show ads).`, `“${t.title}” YouTube se chala raha hoon.`), { voice: ctx.voice, ...ctx.meta, trackIds: [t.id] });
      }
      return reply(YOUTUBE_FALLBACK_REPLY[result.reason] ?? `I couldn’t find “${q}” anywhere I can play it. Try a singer, a film or a mood.`, { voice: ctx.voice, ...ctx.meta });
    },
    [dispatch, reply],
  );

  /** Runs one validated command, using the conversation so far. */
  const execute = useCallback(
    async (command, text, { voice = false } = {}) => {
      const { intent, params, language } = command;
      const meta = { intent, source: command.source ?? 'device' };
      const ctx = { language, voice, meta };
      const { player, library, settings } = store.getState();
      const hasTrack = player.index >= 0;
      const current = catalogue.getTrack(player.queue[player.index]);

      // A short answer to SK's last question continues that request.
      const answer = dialogue.answer(text, command);
      if (answer?.kind === 'artist-refine') return playArtist(answer, ctx);
      if (answer?.kind === 'playlist-theme') return createPlaylistFrom(answer.theme, text, ctx);
      if (answer?.kind === 'pick-playlist') {
        const pl = library.playlists.find((p) => p.id === answer.playlist.id);
        return pl?.trackIds.length ? playIds(pl.trackIds, `your playlist “${pl.name}”`, ctx) : reply('That playlist is empty.', { voice, ...meta });
      }
      if (answer?.kind === 'mood-refine') return playOption(answer.option, ctx);
      if (answer?.kind === 'confirm') {
        if (answer.yes) return playTarget(answer.target, ctx);
        return reply(say(language, 'Okay. Say the song, singer or film again, a bit slower.', 'Theek hai. Gaane ka naam phir se boliye.'), { voice, expectsAnswer: true, ...meta });
      }
      if (answer?.kind === 'pick-playlist-add') {
        const pl = library.playlists.find((p) => p.id === answer.playlist.id);
        const track = catalogue.getTrack(answer.trackId);
        if (!pl || !track) return reply('That playlist or song is no longer there.', { voice, ...meta });
        return addCurrentTo(pl, track, ctx);
      }

      switch (intent) {
        case 'wake':
          return reply(say(language, 'Yes, I’m listening. What would you like to hear?', 'Haan, main sun raha hoon. Kya sunna hai?'), { voice: true, expectsAnswer: true, ...meta });
        case 'play': {
          const q = params.query;
          if (/\b(liked|favou?rites?)\b/i.test(q)) {
            if (!library.likedTrackIds.length) return reply('Your Liked Songs list is empty. Tap the heart on any song to save it.', { voice, ...meta });
            return playIds([...library.likedTrackIds].reverse(), 'your Liked Songs', ctx);
          }
          // Kinds of music outside the SK catalogue: live shelves, charts and free full-length music.
          const nq = normalize(q);
          if (FREE_WORDS.test(nq)) {
            const free = /piano/u.test(nq) ? 'free-piano' : /jazz/u.test(nq) ? 'free-jazz' : /(ambient|focus)/u.test(nq) ? 'free-ambient' : /(hip ?hop|beats)/u.test(nq) ? 'free-hiphop' : 'free-lofi';
            return playShelf(free, ctx);
          }
          const kind = shelfWordIn(nq);
          if (kind && !engine.parseQuery(q).artistIds.length) return playShelf(kind, ctx);
          // "Play Atif Aslam": ask which songs, like a person would.
          const parsed = engine.parseQuery(q);
          const artistOnly = parsed.artistIds.length === 1 && !parsed.movieId && !Object.keys(parsed.filters).length && !parsed.text;
          if (artistOnly) {
            const artist = catalogue.getArtist(parsed.artistIds[0]);
            dialogue.setPending({ kind: 'artist-refine', artist: { id: artist.id, name: artist.name } });
            return reply(say(language, `Sure. Do you want ${artist.name}’s romantic songs, latest releases, or popular songs?`, `Zaroor. ${artist.name} ke romantic gaane, naye gaane, ya popular gaane?`), {
              voice,
              expectsAnswer: true,
              quickReplies: ['Romantic', 'Latest releases', 'Popular songs'],
              ...meta,
            });
          }
          // "Shah Rukh Khan songs": songs from the films of a hero or heroine.
          const actor = !parsed.artistIds.length && !parsed.movieId ? engine.fuzzyFind(q, { kinds: ['actor'], min: FUZZY.play })[0] : null;
          if (actor) return playTarget(actor, ctx);
          if (PAKISTANI.test(normalize(q))) {
            dispatch(assistantActions.setStatus('thinking'));
            const shelf = await shelfSongs(shelvesFor('pakistani', normalize(q), 'relevance')).finally(() => dispatch(assistantActions.setStatus('idle')));
            if (shelf.ids.length) return playIds(shelf.ids, 'Pakistani music from Coke Studio and Pakistani pop', ctx);
          }
          const result = engine.resolvePlay(q);
          if (result.kind === 'play') return playIds(result.trackIds, result.label, result.note ? { ...ctx, intro: result.note } : ctx);
          // A name the recogniser may have misheard ("kesaria", "arjit singh"): play it, or ask.
          if (result.kind !== 'clarify') {
            const [guess] = engine.fuzzyFind(q, { min: FUZZY.ask });
            if (guess && guess.confidence >= FUZZY.play) return playTarget(guess, ctx);
            if (guess) {
              dialogue.setPending({ kind: 'confirm', target: guess });
              return reply(say(language, `Did you say “${guess.name}”?`, `Kya aapne “${guess.name}” kaha?`), { voice, expectsAnswer: true, quickReplies: ['Yes', 'No'], ...meta });
            }
          }
          // Not in the SK catalogue: look in Apple's catalogue for the artist or the song.
          dispatch(assistantActions.setStatus('thinking'));
          const online = await onlineSongs(q, { country: settings.discoveryCountry }).finally(() => dispatch(assistantActions.setStatus('idle')));
          const exactArtist = online.artists?.find((a) => squash(a.name) === squash(q));
          if (exactArtist) {
            dialogue.setPending({ kind: 'artist-refine', artist: { id: null, name: exactArtist.name } });
            return reply(`Sure. Do you want ${exactArtist.name}’s latest releases or popular songs? You can add a mood too.`, {
              voice,
              expectsAnswer: true,
              quickReplies: ['Latest releases', 'Popular songs', 'Romantic'],
              ...meta,
            });
          }
          if (result.kind === 'clarify' && !online.ids.length) {
            dialogue.setResults(result.options);
            return reply(`${result.prompt} You can say “the first one” or “the second one”.`, { voice, ...meta, options: result.options, expectsAnswer: true });
          }
          if (online.ids.length) return playIds(online.ids, `results for “${q}”`, { ...ctx, intro: `I found “${q}” in Apple’s catalogue.` });
          // Nowhere else: find it on YouTube and play it here, in the official player.
          return playFromYouTube(q, ctx);
        }
        case 'playIndex': {
          const id = dialogue.resultAt(params.index);
          if (!id) return reply('I haven’t shown you a list yet. Ask me for a singer, a film or a mood first.', { voice, ...meta });
          const results = dialogue.getResults();
          const start = results.indexOf(id);
          dispatch(playerActions.playTracks({ trackIds: results, startIndex: start, context: { type: 'assistant', id: 'results', label: 'SK results' } }));
          const t = catalogue.getTrack(id);
          return reply(say(language, `Playing “${t.title}” by ${primaryArtist(t)}.`, `“${t.title}” chala raha hoon.`), { voice, ...meta });
        }
        case 'stop':
          stopSpeaking();
          if (!hasTrack) return reply('Nothing is playing.', { voice: false, ...meta });
          stopPlayback();
          return reply(say(language, 'Stopped.', 'Band kar diya.'), { voice: false, ...meta });
        case 'nowPlaying': {
          if (!current) return reply('Nothing is playing right now.', { voice, ...meta });
          if (params.aspect === 'singer') return reply(say(language, `“${current.title}” is sung by ${artistNamesOf(current)}.`, `“${current.title}” ${artistNamesOf(current)} ne gaaya hai.`), { voice, ...meta, trackIds: [current.id] });
          if (params.aspect === 'movie') {
            const movie = current.movieId ? catalogue.getMovie(current.movieId) : null;
            if (movie) return reply(say(language, `It’s from the film ${movie.title} (${movie.year}).`, `Ye ${movie.title} (${movie.year}) film ka gaana hai.`), { voice, ...meta, link: { to: `/movie/${movie.id}`, label: 'Open film' } });
            const album = current.album ?? catalogue.getAlbum(current.albumId)?.title;
            return reply(album ? `I don’t know a film for it; it’s from “${album}”.` : 'I don’t know which film this is from.', { voice, ...meta });
          }
          const source = store.getState().playback;
          const album = current.album ?? catalogue.getAlbum(current.albumId)?.title;
          const how = source.trackId === current.id && source.sourceId?.startsWith('itunes-preview:') ? ' You’re hearing Apple’s 30-second preview.' : '';
          return reply(`This is “${current.title}” by ${artistNamesOf(current)}${album ? `, from ${album}` : ''}${current.year ? ` (${current.year})` : ''}.${how}`, { voice, ...meta, trackIds: [current.id] });
        }
        case 'discover': {
          const q = params.query ?? '';
          const region = params.region ?? 'any';
          const sort = params.sort ?? 'relevance';
          const moodWord = Object.values(MOODS_BY_ID).find((m) => [m.id, ...m.aliases].some((a) => q.split(' ').includes(normalize(a))));
          const rest = q.replace(/\b(pakistani|pakistan|indian|bollywood|hindi|english|international|hollywood|western|punjabi|marathi|tamil|telugu|malayalam|kannada|bengali|bangla|gujarati|bhojpuri|urdu)\b/gu, '').trim();
          const restNoMood = moodWord ? rest.replace(new RegExp(`\\b(${[moodWord.id, ...moodWord.aliases].map(normalize).join('|')})\\b`, 'gu'), '').trim() : rest;
          dispatch(assistantActions.setStatus('thinking'));
          const found = await (restNoMood
            ? onlineSongs(`${restNoMood} ${region === 'pakistani' ? 'pakistan' : ''}`.trim(), { country: settings.discoveryCountry, sort })
            : shelfSongs(shelvesFor(region, q, sort))
          ).finally(() => dispatch(assistantActions.setStatus('idle')));
          if (!found.ids.length) return reply(found.ok ? 'I didn’t find new songs for that. Try naming a singer.' : 'I couldn’t reach the online music catalogue just now. Try again in a moment.', { voice, ...meta });
          const regionLabel = { pakistani: 'Pakistani', indian: 'Indian', regional: 'regional', international: 'international', any: '' }[region];
          const label = `${sort === 'recent' ? 'new' : ''} ${regionLabel} songs`.replace(/\s+/g, ' ').trim();
          const moodNote = moodWord ? ` Apple’s catalogue doesn’t tag songs by mood, so these aren’t filtered as ${moodWord.label.toLowerCase()}; name a singer to narrow them down.` : '';
          return playIds(found.ids, label, { ...ctx, intro: `Here are ${label} from Apple’s catalogue.${moodNote}` });
        }
        case 'similar': {
          if (!current) return reply('Play a song first, then I can find more like it.', { voice, ...meta });
          if (!current.external) return playIds([current.id, ...engine.recommend.similarTracks(current.id, 15)].slice(1), `songs like “${current.title}”`, ctx);
          const online = await onlineSongs(primaryArtist(current), { country: settings.discoveryCountry, artistName: primaryArtist(current) });
          const ids = online.ids.filter((id) => id !== current.id);
          if (!ids.length) return reply('I couldn’t find similar songs just now.', { voice, ...meta });
          return playIds(ids, `more from ${primaryArtist(current)}`, { ...ctx, intro: `For songs outside the SK catalogue I match by artist, so here’s more from ${primaryArtist(current)}.` });
        }
        case 'playPlaylist': {
          const lists = library.playlists.filter((p) => p.trackIds.length);
          if (!lists.length) return reply('You don’t have a playlist with songs yet. Say “create a playlist” and I’ll make one.', { voice, ...meta });
          const named = params.name ? lists.find((p) => normalize(p.name).includes(normalize(params.name))) : null;
          if (named || lists.length === 1) {
            const pl = named ?? lists[0];
            return playIds(pl.trackIds, `your playlist “${pl.name}”`, ctx);
          }
          const options = lists.slice(0, 4).map((p) => ({ id: p.id, name: p.name }));
          dialogue.setPending({ kind: 'pick-playlist', options });
          return reply(`Which playlist? ${options.map((o, i) => `${i + 1}. ${o.name}`).join(', ')}.`, { voice, expectsAnswer: true, quickReplies: options.map((o) => o.name), ...meta });
        }
        case 'pause':
          if (!hasTrack) return reply('Nothing is playing right now.', { voice, ...meta });
          dispatch(playerActions.pause());
          return reply(say(language, 'Paused.', 'Ruk gaya.'), { voice, ...meta });
        case 'resume': {
          if (!hasTrack) {
            const first = dialogue.resultAt(0);
            if (first) return playIds(dialogue.getResults(), 'your results', ctx);
            return reply('There is nothing to resume yet. Ask me to play something!', { voice, ...meta });
          }
          dispatch(playerActions.play());
          return reply(say(language, `Resuming “${current.title}”.`, `“${current.title}” phir se chal raha hai.`), { voice, ...meta });
        }
        case 'next':
          if (!hasTrack) return reply('Start something first, then I can skip ahead.', { voice, ...meta });
          dispatch(playerActions.next());
          return reply(say(language, 'Next song.', 'Agla gaana!'), { voice, ...meta });
        case 'previous':
          if (!hasTrack) return reply('Nothing to go back to yet.', { voice, ...meta });
          previousOrRestart();
          return reply(say(language, 'Going back.', 'Pichla gaana.'), { voice, ...meta });
        case 'shuffle':
          dispatch(playerActions.toggleShuffle(params.enabled));
          return reply(params.enabled ? 'Shuffle is on.' : 'Shuffle is off.', { voice, ...meta });
        case 'repeat':
          dispatch(playerActions.setRepeat(params.mode));
          return reply({ one: 'Repeating this song.', all: 'Repeating the whole queue.', off: 'Repeat is off.' }[params.mode], { voice, ...meta });
        case 'like':
          if (!current) return reply('Play a song first and I will save it to your favourites.', { voice, ...meta });
          dispatch(libraryActions.setLiked({ trackId: current.id, liked: true }));
          return reply(say(language, `Saved “${current.title}” to your Liked Songs.`, `“${current.title}” aapke Liked Songs mein save ho gaya.`), { voice, ...meta });
        case 'createPlaylist':
          if (!params.query) {
            dialogue.setPending({ kind: 'playlist-theme' });
            return reply('Sure. What should it be? Say a mood, a singer or an occasion, like “evening drive”.', { voice, expectsAnswer: true, ...meta });
          }
          return createPlaylistFrom(params.query, text, ctx);
        case 'playRecent': {
          const ids = [...new Set(library.history.map((h) => h.trackId))].slice(0, 25);
          if (!ids.length) return reply('Your listening history is empty (or turned off in Settings → Privacy).', { voice, ...meta });
          return playIds(ids, 'your recently played songs', ctx);
        }
        case 'volume': {
          if (params.direction === 'set') dispatch(playerActions.setVolume(params.level));
          else dispatch(playerActions.nudgeVolume(params.direction === 'up' ? 0.15 : -0.15));
          const level = Math.round(store.getState().player.volume * 100);
          return reply(say(language, `Volume is now ${level}%.`, `Awaaz ab ${level}% hai.`), { voice, ...meta });
        }
        case 'mute':
          dispatch(playerActions.setMuted(params.enabled));
          return reply(params.enabled ? 'Muted.' : 'Sound is back on.', { voice, ...meta });
        case 'mood': {
          const opts = moodOptions(params.mood ?? 'peaceful');
          dialogue.setPending({ kind: 'mood-refine', options: opts.options });
          return reply(say(language, opts.en, opts.hi), { voice, expectsAnswer: true, quickReplies: opts.options.map((o) => o.label), ...meta });
        }
        case 'recommend': {
          const { personalised, preferredLanguages } = settings;
          const hasSignals = library.likedTrackIds.length || library.history.length || library.followedArtistIds?.length;
          if (personalised && hasSignals) {
            const mixes = engine.recommend.madeForYou({
              likedIds: library.likedTrackIds,
              historyIds: library.history.map((h) => h.trackId),
              followedArtistIds: library.followedArtistIds ?? [],
              preferredLanguages,
            });
            const mix = mixes.find((m) => m.trackIds?.length);
            if (mix) return playIds(mix.trackIds, mix.title, { ...ctx, intro: `Here’s “${mix.title}”, picked from what you play and like. It’s worked out on your device.` });
          }
          const hour = new Date().getHours();
          const mood = hour >= 22 || hour < 5 ? 'late-night' : hour < 11 ? 'peaceful' : hour < 17 ? 'happy' : 'romantic';
          const mix = engine.recommend.moodMix({ mood, minutes: 45 });
          const why = personalised ? 'You haven’t liked or played much yet, so' : 'Personal picks are off in Settings › Privacy, so';
          return playIds(mix.trackIds, `${MOODS_BY_ID[mood].label.toLowerCase()} picks`, { ...ctx, intro: `${why} here’s a ${MOODS_BY_ID[mood].label.toLowerCase()} mix for this time of day.` });
        }
        case 'queue': {
          const q = params.query ?? '';
          const result = engine.resolvePlay(q);
          let id = result.kind === 'play' ? result.trackIds[0] : result.kind === 'clarify' ? result.options[0] : null;
          if (!id) {
            dispatch(assistantActions.setStatus('thinking'));
            const online = await onlineSongs(q, { country: settings.discoveryCountry, limit: 1 }).finally(() => dispatch(assistantActions.setStatus('idle')));
            id = online.ids[0] ?? null;
          }
          const track = id ? catalogue.getTrack(id) : null;
          if (!track) return reply(`I couldn’t find “${q}”.`, { voice, ...meta });
          dispatch(playerActions.addToQueue([track.id]));
          return reply(say(language, `Added “${track.title}” by ${primaryArtist(track)} to the queue.`, `“${track.title}” queue mein daal diya.`), { voice, ...meta, trackIds: [track.id] });
        }
        case 'addToPlaylist': {
          if (!current) return reply('Play a song first, then I can add it to a playlist.', { voice, ...meta });
          const lists = library.playlists;
          if (params.name) {
            const wanted = normalize(params.name);
            const exact = lists.find((p) => normalize(p.name) === wanted);
            if (exact) return addCurrentTo(exact, current, ctx);
            const close = lists.filter((p) => normalize(p.name).includes(wanted) || wanted.includes(normalize(p.name)));
            if (close.length === 1) return addCurrentTo(close[0], current, ctx);
            if (close.length > 1) {
              // "Road trip" fits "Road Trip" and "Road Trip 2": ask instead of guessing.
              const options = close.slice(0, 4).map((p) => ({ id: p.id, name: p.name }));
              dialogue.setPending({ kind: 'pick-playlist-add', options, trackId: current.id });
              return reply(`Which one? ${options.map((o, i) => `${i + 1}. ${o.name}`).join(', ')}.`, { voice, expectsAnswer: true, quickReplies: options.map((o) => o.name), ...meta });
            }
            const name = params.name.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 80);
            const action = libraryActions.createPlaylist({ name, description: 'Created by SK.', trackIds: [current.id] });
            dispatch(action);
            return reply(`You didn’t have a playlist called “${name}”, so I made one and added “${current.title}”.`, { voice, ...meta, link: { to: `/playlist/${action.payload.id}`, label: 'Open playlist' } });
          }
          if (!lists.length) return reply('You don’t have a playlist yet. Say “add this song to” and a name, and I’ll make one.', { voice, ...meta });
          if (lists.length === 1) return addCurrentTo(lists[0], current, ctx);
          const options = lists.slice(0, 4).map((p) => ({ id: p.id, name: p.name }));
          dialogue.setPending({ kind: 'pick-playlist-add', options, trackId: current.id });
          return reply(`Which playlist? ${options.map((o, i) => `${i + 1}. ${o.name}`).join(', ')}.`, { voice, expectsAnswer: true, quickReplies: options.map((o) => o.name), ...meta });
        }
        case 'removeFromPlaylist': {
          if (!current) return reply('Play the song you want to remove first.', { voice, ...meta });
          const lists = library.playlists;
          const holding = lists.filter((p) => p.trackIds.includes(current.id));
          const named = params.name ? lists.find((p) => normalize(p.name).includes(normalize(params.name)) || normalize(params.name).includes(normalize(p.name))) : null;
          const playingFrom = player.context?.type === 'playlist' ? lists.find((p) => p.id === player.context.id) : null;
          const pl = params.name ? named : playingFrom ?? (holding.length === 1 ? holding[0] : null);
          if (!pl) {
            if (params.name) return reply(`I couldn’t find a playlist called “${params.name}”.`, { voice, ...meta });
            if (!holding.length) return reply(`“${current.title}” isn’t in any of your playlists.`, { voice, ...meta });
            return reply(`It’s in ${holding.map((p) => `“${p.name}”`).join(' and ')}. Say “remove this song from” and the playlist’s name.`, { voice, ...meta });
          }
          if (!pl.trackIds.includes(current.id)) return reply(`“${current.title}” isn’t in “${pl.name}”.`, { voice, ...meta });
          dispatch(libraryActions.removeTrackFromPlaylist({ id: pl.id, trackId: current.id }));
          return reply(`Removed “${current.title}” from “${pl.name}”.`, { voice, ...meta, link: { to: `/playlist/${pl.id}`, label: 'Open playlist' } });
        }
        case 'search': {
          const q = params.query ?? '';
          const found = engine.search(q);
          let ids = found.trackIds.slice(0, 5);
          if (ids.length < 5) {
            dispatch(assistantActions.setStatus('thinking'));
            const online = await onlineSongs(q, { country: settings.discoveryCountry, limit: 10 }).finally(() => dispatch(assistantActions.setStatus('idle')));
            ids = [...ids, ...online.ids.filter((id) => !ids.includes(id))].slice(0, 5);
          }
          const link = { to: `/search?q=${encodeURIComponent(q)}`, label: 'See all results' };
          if (!ids.length) return reply(`I couldn’t find anything for “${q}”.`, { voice, ...meta, link });
          dialogue.setResults(ids);
          return reply(`Here’s what I found for “${q}”. Say “play number 1”, or open all the results.`, { voice, ...meta, trackIds: ids, numbered: true, link });
        }
        case 'seek': {
          if (!hasTrack) return reply('Nothing is playing right now.', { voice, ...meta });
          seek(Math.max(0, getPosition() + params.seconds));
          const n = Math.abs(params.seconds);
          return reply(params.seconds > 0 ? say(language, `Forward ${n} seconds.`, `${n} second aage.`) : say(language, `Back ${n} seconds.`, `${n} second peeche.`), { voice: false, ...meta });
        }
        case 'restart': {
          if (hasTrack) {
            seek(0);
            dispatch(playerActions.play());
            return reply(say(language, `Playing “${current.title}” again.`, `“${current.title}” phir se.`), { voice, ...meta });
          }
          const last = library.history[0]?.trackId;
          if (!last || !catalogue.getTrack(last)) return reply('There’s nothing to play again yet.', { voice, ...meta });
          return playIds([last], `“${catalogue.getTrack(last).title}” again`, ctx);
        }
        case 'clearQueue':
          dispatch(playerActions.clearUpcoming());
          return reply(say(language, 'Cleared the songs coming up next.', 'Queue khali kar di.'), { voice, ...meta });
        case 'playNext': {
          const q = params.query ?? '';
          const result = engine.resolvePlay(q);
          let id = result.kind === 'play' ? result.trackIds[0] : result.kind === 'clarify' ? result.options[0] : null;
          if (!id) id = engine.fuzzyFind(q, { kinds: ['track'], min: FUZZY.play })[0]?.id ?? null;
          if (!id) {
            dispatch(assistantActions.setStatus('thinking'));
            const online = await onlineSongs(q, { country: settings.discoveryCountry, limit: 1 }).finally(() => dispatch(assistantActions.setStatus('idle')));
            id = online.ids[0] ?? null;
          }
          const track = id ? catalogue.getTrack(id) : null;
          if (!track) return reply(`I couldn’t find “${q}”.`, { voice, ...meta });
          dispatch(hasTrack ? playerActions.playNext([track.id]) : playerActions.playTracks({ trackIds: [track.id], context: { type: 'assistant', id: 'next', label: 'SK' } }));
          return reply(say(language, `“${track.title}” will play next.`, `“${track.title}” iske baad bajega.`), { voice, ...meta, trackIds: [track.id] });
        }
        case 'sameArtist': {
          if (!current) return reply('Play a song first, then I can find more by the same singer.', { voice, ...meta });
          const name = primaryArtist(current);
          const artistId = current.artistIds?.[0];
          const own = artistId ? (catalogue.getArtist(artistId)?.trackIds ?? []).filter((id) => id !== current.id) : [];
          if (own.length) return playIds(own, `more from ${name}`, ctx);
          const online = await onlineSongs(name, { country: settings.discoveryCountry, artistName: name });
          const ids = online.ids.filter((id) => id !== current.id);
          return ids.length ? playIds(ids, `more from ${name}`, ctx) : reply(`I couldn’t find more songs by ${name} just now.`, { voice, ...meta });
        }
        case 'navigate': {
          let path = PAGE_PATHS[params.page] ?? null;
          let label = params.page;
          if (params.page === 'queue') {
            dispatch(playerActions.setQueueOpen(true));
            return reply('Here’s your queue.', { voice: false, ...meta });
          }
          if (params.page === 'artist' || params.page === 'movie') {
            const kind = params.page === 'movie' ? 'movie' : 'artist';
            const [hit] = engine.fuzzyFind(params.query ?? '', { kinds: [kind], min: FUZZY.ask });
            if (!hit) return reply(`I couldn’t find a ${kind === 'movie' ? 'film' : 'singer'} called “${params.query}”.`, { voice, ...meta });
            path = `/${kind}/${hit.id}`;
            label = hit.name;
          }
          if (!path) return reply('I can’t open that page.', { voice, ...meta });
          navigateTo(path);
          return reply(say(language, `Opening ${label}.`, `${label} khol raha hoon.`), { voice: false, ...meta, link: { to: path, label: 'Open' } });
        }
        case 'confirm':
          return reply('There’s nothing to confirm right now. Ask me for a song, a singer or a mood.', { voice, ...meta });
        case 'help':
          return reply(`Here are things you can say: ${HELP.join(' · ')}`, { voice: false, ...meta });
        default:
          return reply('Sorry, I did not catch that. Try “play Atif Aslam” or “next song”.', { voice, ...meta });
      }
    },
    [addCurrentTo, createPlaylistFrom, dispatch, playArtist, playFromYouTube, playIds, playOption, playShelf, playTarget, reply, store],
  );

  /**
   * Interprets what the listener typed or said, then executes it. With the "Server AI" flag on and
   * OpenAI configured on the server, the server interprets; its answer is validated again here
   * against the same command schema before anything runs. Otherwise interpretation stays on-device.
   */
  const run = useCallback(
    async (utterance, { via = 'text' } = {}) => {
      const text = String(utterance ?? '').trim().slice(0, 300);
      if (!text) return;
      stopSpeaking();
      dispatch(assistantActions.addMessage({ role: 'user', text, via }));
      const useServer = store.getState().admin.flags.llmIntents && serverAi.provider === 'openai' && !dialogue.getPending();
      let command = null;
      if (useServer) {
        dispatch(assistantActions.setStatus('thinking'));
        try {
          const fromServer = await api('/ai/interpret', { method: 'POST', body: { text } });
          const { intent, params } = fromServer;
          if (validateCommand({ intent, params }).valid) command = { intent, params, language: fromServer.language ?? 'en', source: fromServer.source };
        } catch {
          command = null; // fall back to on-device interpretation
        } finally {
          dispatch(assistantActions.setStatus('idle'));
        }
      }
      command ??= { ...engine.parseCommand(text), source: 'device' };
      try {
        await execute(localise(command, text), text, { voice: via === 'voice' });
      } catch {
        dispatch(assistantActions.setStatus('idle'));
        reply('Something went wrong while I was doing that. Please try again.');
      }
    },
    [dispatch, execute, reply, store],
  );

  /** Answers a clarification by choosing one of the offered songs. */
  const choose = useCallback(
    (messageId, trackId) => {
      dispatch(assistantActions.resolveClarification(messageId));
      const track = catalogue.getTrack(trackId);
      dispatch(assistantActions.addMessage({ role: 'user', text: `${track.title} — ${artistNamesOf(track)}` }));
      const similar = track.external ? [] : engine.recommend.similarTracks(trackId, 14);
      playIds([trackId, ...similar], `“${track.title}”${similar.length ? ' and similar songs' : ''}`);
    },
    [dispatch, playIds],
  );

  return { run, choose };
}
