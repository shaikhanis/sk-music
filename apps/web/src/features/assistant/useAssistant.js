import { useCallback, useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { hasDevanagari, transliterate } from '@sk/music-engine';
import { validateCommand } from '@sk/api-contracts';
import { assistantActions } from './assistantSlice.js';
import { playerActions } from '../player/playerSlice.js';
import { libraryActions } from '../library/librarySlice.js';
import { engine, catalogue } from '../../services/engine.js';
import { previousOrRestart } from '../../services/playback/playbackService.js';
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
  '“Play Tum Hi Ho”',
  '“Kishore Kumar romantic songs”',
  '“Music from Rockstar”',
  '“Kuch sad sunao”',
  '“Next song”, “Pause”, “Repeat this song”',
  '“Create a romantic playlist”',
  '“Lower the volume”',
];

/** Friendly replies; Hinglish when the listener speaks Hinglish or Hindi. */
const say = (language, en, hi) => (language === 'en' ? en : hi ?? en);

/**
 * Executes validated SK AI commands. Every intent maps to a fixed, pre-written action:
 * the assistant cannot run arbitrary code, only these handlers.
 */
export function useAssistant() {
  const dispatch = useDispatch();
  const store = useStore();

  const reply = useCallback((text, extra = {}) => dispatch(assistantActions.addMessage({ role: 'sk', text, ...extra })), [dispatch]);

  const playResult = useCallback(
    (trackIds, label, language) => {
      dispatch(playerActions.playTracks({ trackIds, startIndex: 0, context: { type: 'assistant', id: label, label } }));
      const first = catalogue.getTrack(trackIds[0]);
      reply(say(language, `Playing ${label}. Starting with “${first.title}”.`, `Chaliye! ${label} — shuru karte hain “${first.title}” se.`), { trackIds: trackIds.slice(0, 3) });
    },
    [dispatch, reply],
  );

  useEffect(() => {
    checkServerAi();
  }, []);

  /** Runs one validated command. Every intent maps to a fixed, pre-written action. */
  const execute = useCallback(
    (command, text) => {
      const { intent, params, language } = command;
      const meta = { intent, source: command.source ?? 'device' };
      const { player, library } = store.getState();
      const hasTrack = player.index >= 0;
      const current = catalogue.getTrack(player.queue[player.index]);

      switch (intent) {
        case 'play': {
          if (/\b(liked|favou?rites?)\b/i.test(params.query)) {
            if (!library.likedTrackIds.length) return reply('Your Liked Songs list is empty. Tap the heart on any song to save it.', meta);
            return playResult([...library.likedTrackIds].reverse(), 'your Liked Songs', language);
          }
          const result = engine.resolvePlay(params.query);
          if (result.kind === 'play') return playResult(result.trackIds, result.label, language);
          if (result.kind === 'clarify') return reply(result.prompt, { ...meta, options: result.options });
          return reply(
            `${result.message}${result.suggestions.length ? ' Did you mean one of these?' : ' Try a singer, film, decade or mood.'}`,
            { ...meta, suggestions: result.suggestions },
          );
        }
        case 'pause':
          if (!hasTrack) return reply('Nothing is playing right now.', meta);
          dispatch(playerActions.pause());
          return reply(say(language, 'Paused.', 'Ruk gaya.'), meta);
        case 'resume':
          if (!hasTrack) return reply('There is nothing to resume yet. Ask me to play something!', meta);
          dispatch(playerActions.play());
          return reply(say(language, `Resuming “${current.title}”.`, `“${current.title}” phir se chal raha hai.`), meta);
        case 'next':
          if (!hasTrack) return reply('Start something first, then I can skip ahead.', meta);
          dispatch(playerActions.next());
          return reply(say(language, 'Skipping to the next song.', 'Agla gaana!'), meta);
        case 'previous':
          if (!hasTrack) return reply('Nothing to go back to yet.', meta);
          previousOrRestart();
          return reply(say(language, 'Going back.', 'Pichla gaana.'), meta);
        case 'shuffle':
          dispatch(playerActions.toggleShuffle(params.enabled));
          return reply(params.enabled ? 'Shuffle is on.' : 'Shuffle is off.', meta);
        case 'repeat':
          dispatch(playerActions.setRepeat(params.mode));
          return reply({ one: 'Repeating this song.', all: 'Repeating the whole queue.', off: 'Repeat is off.' }[params.mode], meta);
        case 'like':
          if (!current) return reply('Play a song first and I will save it to your favourites.', meta);
          dispatch(libraryActions.setLiked({ trackId: current.id, liked: true }));
          return reply(say(language, `Saved “${current.title}” to your Liked Songs.`, `“${current.title}” aapke Liked Songs mein save ho gaya.`), meta);
        case 'createPlaylist': {
          const result = engine.resolvePlay(params.query || 'something');
          const trackIds = result.kind === 'play' ? result.trackIds.slice(0, 20) : result.kind === 'clarify' ? result.options : [];
          if (!trackIds.length) return reply('I could not find songs for that playlist. Try a mood, singer or decade.', meta);
          const action = libraryActions.createPlaylist({ name: params.name, description: `Created by SK AI from “${text.slice(0, 80)}”.`, trackIds });
          dispatch(action);
          return reply(`Created “${action.payload.name}” with ${trackIds.length} songs.`, { ...meta, link: { to: `/playlist/${action.payload.id}`, label: 'Open playlist' } });
        }
        case 'playRecent': {
          const ids = [...new Set(library.history.map((h) => h.trackId))].slice(0, 25);
          if (!ids.length) return reply('Your listening history is empty (or turned off in Settings → Privacy).', meta);
          return playResult(ids, 'your recently played songs', language);
        }
        case 'volume': {
          if (params.direction === 'set') dispatch(playerActions.setVolume(params.level));
          else dispatch(playerActions.nudgeVolume(params.direction === 'up' ? 0.15 : -0.15));
          const level = Math.round(store.getState().player.volume * 100);
          return reply(say(language, `Volume is now ${level}%.`, `Awaaz ab ${level}% hai.`), meta);
        }
        case 'mute':
          dispatch(playerActions.setMuted(params.enabled));
          return reply(params.enabled ? 'Muted.' : 'Sound is back on.', meta);
        case 'help':
          return reply(`Here are things you can say: ${HELP.join(' · ')}`, meta);
        default:
          return reply('Sorry, I did not catch that. Try “play 90s Bollywood hits” or “next song”.', meta);
      }
    },
    [dispatch, playResult, reply, store],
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
      dispatch(assistantActions.addMessage({ role: 'user', text, via }));
      const useServer = store.getState().admin.flags.llmIntents && serverAi.provider === 'openai';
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
      execute(localise(command, text), text);
    },
    [dispatch, execute, store],
  );

  /** Answers a clarification by choosing one of the offered songs. */
  const choose = useCallback(
    (messageId, trackId) => {
      dispatch(assistantActions.resolveClarification(messageId));
      const track = catalogue.getTrack(trackId);
      dispatch(assistantActions.addMessage({ role: 'user', text: `${track.title} — ${catalogue.names(track.artistIds).join(', ')}` }));
      playResult([trackId, ...engine.recommend.similarTracks(trackId, 14)], `“${track.title}” and similar songs`, 'en');
    },
    [dispatch, playResult],
  );

  return { run, choose };
}
