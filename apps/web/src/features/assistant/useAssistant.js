import { useCallback, useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { hasDevanagari, transliterate } from '@sk/music-engine';
import { createDialogue } from '@sk/music-engine/assistant/dialogue';
import { REGION_PAGES } from '@sk/music-engine/discover/shelves';
import { validateCommand } from '@sk/api-contracts';
import { MOODS_BY_ID, normalize } from '@sk/shared';
import { assistantActions } from './assistantSlice.js';
import { playerActions } from '../player/playerSlice.js';
import { libraryActions } from '../library/librarySlice.js';
import { engine, catalogue } from '../../services/engine.js';
import { previousOrRestart, registerStreamTracks, stopPlayback } from '../../services/playback/playbackService.js';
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
  '“Play Atif Aslam”',
  '“Play the second one”',
  '“Find new Pakistani songs”',
  '“Kuch sad sunao”',
  '“What is playing?”',
  '“Add it to favourites”',
  '“Play something like this”',
  '“Create a playlist”',
  '“Next song”, “Pause”, “Stop”',
];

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

      switch (intent) {
        case 'wake':
          return reply(say(language, 'Yes, I’m listening. What would you like to hear?', 'Haan, main sun raha hoon. Kya sunna hai?'), { voice: true, expectsAnswer: true, ...meta });
        case 'play': {
          const q = params.query;
          if (/\b(liked|favou?rites?)\b/i.test(q)) {
            if (!library.likedTrackIds.length) return reply('Your Liked Songs list is empty. Tap the heart on any song to save it.', { voice, ...meta });
            return playIds([...library.likedTrackIds].reverse(), 'your Liked Songs', ctx);
          }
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
          if (PAKISTANI.test(normalize(q))) {
            dispatch(assistantActions.setStatus('thinking'));
            const shelf = await shelfSongs(shelvesFor('pakistani', normalize(q), 'relevance')).finally(() => dispatch(assistantActions.setStatus('idle')));
            if (shelf.ids.length) return playIds(shelf.ids, 'Pakistani music from Coke Studio and Pakistani pop', ctx);
          }
          const result = engine.resolvePlay(q);
          if (result.kind === 'play') return playIds(result.trackIds, result.label, ctx);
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
          if (!online.ok) return reply('I couldn’t reach the online music catalogue just now, and that isn’t in the SK catalogue. Try again in a moment.', { voice, ...meta });
          return reply(`${result.message ?? `I couldn’t find “${q}”.`} Try a singer, a film or a mood.`, { voice, ...meta, suggestions: result.suggestions ?? [] });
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
        case 'help':
          return reply(`Here are things you can say: ${HELP.join(' · ')}`, { voice: false, ...meta });
        default:
          return reply('Sorry, I did not catch that. Try “play Atif Aslam” or “next song”.', { voice, ...meta });
      }
    },
    [createPlaylistFrom, dispatch, playArtist, playIds, reply, store],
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
