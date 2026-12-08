import { validateCommand } from '@sk/api-contracts';
import { MOODS, normalize } from '@sk/shared';
import { stripWakePhrase } from './wakeWord.js';

/**
 * Rule-based SK AI intent parser for English, Hindi (Devanagari) and Hinglish.
 * Phase 5 can swap this for an LLM, but the output must still pass `validateCommand`.
 */

const POLITE = /\b(please|pls|plz|zara|jara|kripya)\b/gu;

// Word lists are normalised the same way as input so Devanagari nukta forms still match.
const has = (text, words) => words.some((w) => new RegExp(`(^|\\s)${normalize(w)}(\\s|$)`, 'u').test(text));

const PLAY_WORDS = ['play', 'bajao', 'baja', 'bajaa', 'bajado', 'chalao', 'chala do', 'chalado', 'sunao', 'suna do', 'sunado', 'lagao', 'laga do', 'put on', 'start', 'बजाओ', 'सुनाओ', 'चलाओ', 'लगाओ'];
const PAUSE_WORDS = ['pause', 'ruko', 'roko', 'rok do', 'rokdo', 'ruk jao', 'band karo', 'band kar do', 'hold', 'रोको', 'रुको', 'बंद करो'];
const RESUME_WORDS = ['resume', 'continue', 'unpause', 'phir se chalao', 'chalu karo', 'chalu', 'wapas chalao', 'जारी रखो', 'फिर से चलाओ'];
const NEXT_WORDS = ['next', 'skip', 'agla', 'agle', 'aage', 'next song', 'अगला', 'आगे'];
const PREV_WORDS = ['previous', 'prev', 'go back', 'back', 'pichla', 'pichhla', 'peeche', 'last song', 'पिछला', 'पीछे'];
const DOWN_WORDS = ['lower', 'decrease', 'reduce', 'down', 'softer', 'quieter', 'kam', 'dheere', 'dhire', 'halka', 'कम', 'धीमे', 'धीरे'];
const UP_WORDS = ['raise', 'increase', 'up', 'louder', 'badhao', 'badha do', 'tez', 'zor se', 'unchi', 'ज़्यादा', 'बढ़ाओ', 'तेज़'];
const VOLUME_WORDS = ['volume', 'sound', 'awaaz', 'awaz', 'aawaz', 'आवाज़', 'आवाज'];

function stripWake(text) {
  return stripWakePhrase(text).replace(POLITE, ' ').replace(/\s+/g, ' ').trim();
}

// Conversation patterns (all on normalised text).
// "Band karo" means "turn it off": stop. "Ruko" / "roko" mean "wait": pause.
const STOP = /^(stop|stop (the )?(music|song|playback|playing|it|everything|all)|bas|bas karo|sab band karo|band karo sab|((gaana|gana|music|song|sab) )?band (karo|kar do|kardo)|बस|बस करो|(गाना )?बंद करो)$/u;
const NOW_PLAYING =
  /(what('?s| is| song is)? (playing|this song|the song|on)|what song is (this|playing|on)|which song is (this|playing)|(song|gaana|gana)( ka)? naam|kaun ?sa (gaana|gana|song)|(ye|yeh) (kaun ?sa|konsa|kya) (gaana|gana|song|chal raha)|कौन सा गाना|(tell me|talk) about (this|the|current) (song|track)|about this song|song (info|details)|who (sings|sang|is singing) (this|it)|who is (the )?singer|singer kaun|kisne (gaaya|gaya|gayi|gaayi)|(is|iss|ye|yeh) (gaane|gane|song) ke baare|which (movie|film) is (this|it)( song)? from|(ye|yeh) (gaana|gana|song) kis (film|movie) (ka|se) hai)/u;
const ORDINALS = {
  first: 0, '1st': 0, one: 0, pehla: 0, pahla: 0, pehle: 0, पहला: 0,
  second: 1, '2nd': 1, two: 1, doosra: 1, dusra: 1, doosre: 1, दूसरा: 1,
  third: 2, '3rd': 2, three: 2, teesra: 2, tisra: 2, तीसरा: 2,
  fourth: 3, '4th': 3, four: 3, chautha: 3, चौथा: 3,
  fifth: 4, '5th': 4, five: 4, paanchva: 4, panchva: 4, पांचवा: 4,
  last: -1, aakhri: -1, akhri: -1,
};
const ORDINAL_PHRASE = new RegExp(
  `^(?:(?:play|bajao|chalao|lagao|sunao)\\s+)?(?:the\\s+)?(?:(?:number|no)\\s+(\\d{1,2})|(${Object.keys(ORDINALS).join('|')}))(?:\\s+(?:one|song|track|wala|waala|vala|gaana|gana|result))?(?:\\s+(?:play|bajao|chalao|lagao|sunao)(?:\\s+karo)?)?$`,
  'u',
);
const SIMILAR = /((something|songs?|kuch|aur) (like|similar to) (this|it|that)|more like (this|it)|isi (tarah|jaisa|jaise) (ka|ke|ki)?|aise (hi )?(aur )?(gaane|gane)|similar songs|(something|kuch) similar)/u;
const DISCOVER_VERB = /\b(find|discover|search for|search|dhundo|dhoondo|dhoondho|khojo|dikhao)\b/u;
const NEW_WORDS = /\b(new|latest|recent|naye|naya|nayi|fresh)\b/u;
const REGION_WORDS = [
  ['pakistani', /\b(pakistani|pakistan|coke studio|psl|urdu)\b/u],
  ['regional', /\b(marathi|tamil|telugu|malayalam|kannada|bengali|bangla|gujarati|bhojpuri|punjabi)\b/u],
  ['international', /\b(english|international|hollywood|western|american|british)\b/u],
  ['indian', /\b(indian|bollywood|hindi)\b/u],
];
const MY_PLAYLIST = /\b(my|mera|meri|mere)\b.*\bplaylist\b|\bplaylist\b.*\b(mera|meri)\b/u;

// Editing playlists and the queue by voice. The song meant is always the one playing.
const THIS_SONG = '(?:this|it|the current|current|yeh|ye|is|iss)(?: (?:song|track|gaana|gana|gaane|gane))?';
const ADD_TO_PLAYLIST = [
  new RegExp(`^(?:add|put|save) ${THIS_SONG} (?:to|in|into|on) (?:a |my |the )?(.*?)(?: playlist)?$`, 'u'),
  new RegExp(`^(?:yeh|ye|is|iss) (?:song|track|gaana|gana|gaane|gane)(?: ko)? (.+?)(?: playlist)? (?:mein|me|main) (?:add|daalo|dalo|daal do|jodo|save)(?: (?:karo|kar do|kardo))?$`, 'u'),
  /^add to (?:a |my )?playlist$/u,
];
const REMOVE_FROM_PLAYLIST = [
  new RegExp(`^(?:remove|delete|take) ${THIS_SONG}(?: out)? (?:from|of) (?:my |the )?(.*?)(?: playlist)?$`, 'u'),
  new RegExp(`^(?:yeh|ye|is|iss) (?:song|track|gaana|gana|gaane|gane)(?: ko)? (.+?)(?: playlist)? se (?:hatao|hata do|nikalo|nikal do|remove karo|remove kar do)$`, 'u'),
];
const QUEUE = [/^(?:add|put) (.+?) (?:to|in|on|into) (?:the |my )?queue$/u, /^queue(?: up)? (.+)$/u, /^(.+?) (?:ko )?queue (?:mein|me) (?:daalo|dalo|daal do|add karo|lagao|laga do)$/u];
const LIKED_NAMES = /^(?:liked|liked songs|favou?rites?|my favou?rites?|favou?rite songs)$/u;
const FAVOURITES_PLAY = /\b(favou?rites?|favou?rite (songs|gaane|gane)|liked songs|pasand ke gaane|pasandida gaane)\b/u;

// "Recommend something" / "kuch accha sunao": SK's own recommender picks.
const RECOMMEND = /\b(recommend|recommendations?|suggest|suggestions?)\b|\bwhat should i (listen to|hear|play)\b|\bkya sun(u|oon|un)\b|\bkuch (accha|acha|achha|badhiya|badiya|mast|alag) (sunao|bajao|chalao|lagao|suna do|baja do)\b|\bsurprise me\b/u;
const RECOMMEND_FILLER = /\b(please|can you|could you|me|some|something|songs?|music|gaane|gane|kuch|for me|mere liye|recommend|recommendations?|suggest|suggestions?|a|an|the|good|accha|acha|achha|badhiya|badiya|mast|alag|sunao|bajao|chalao|lagao|suna do|baja do|surprise|what should i|listen to|hear|play|kya|sunu|sunoon|sunun|to)\b/gu;

// "Mood thoda sad hai", "I'm feeling low": a statement about how the listener feels, not a
// request. SK answers with a question instead of guessing what would help.
const MOOD_CUE = /(^|\s)(mood|feeling|feel|i am|i'm|im|dil|mann|man|aaj|thoda|bahut|bohot|very|so|kaafi|lag raha)(\s|$)/u;
const EXTRA_MOOD_WORDS = [
  ['sad', /(^|\s)(low|down|upset|off|bura|kharab|akela|lonely|depressed)(\s|$)/u],
  ['happy', /(^|\s)(good|great|accha|acha|achha|badhiya|mast|bored)(\s|$)/u],
  ['relax', /(^|\s)(tired|thaka|thaki|thak gaya|thak gayi|stressed|stress|tension|pareshan|anxious)(\s|$)/u],
];

function moodOf(text) {
  for (const m of MOODS) {
    if ([m.id, ...m.aliases].some((a) => new RegExp(`(^|\\s)${normalize(a)}(\\s|$)`, 'u').test(text))) return m.id;
  }
  for (const [mood, re] of EXTRA_MOOD_WORDS) if (re.test(text)) return mood;
  return null;
}

/** Playlist name from what the listener said ("my road trip playlist" → "road trip"). */
const playlistName = (raw) =>
  (raw ?? '')
    .replace(/\b(playlist|my|the|mera|meri|mere|wali|wala|waali|waala)\b/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/** Words that only say what kind of thing to search for ("search singer Shreya Ghoshal"). */
const searchQuery = (text) =>
  ` ${text} `
    .replace(/\s(search|search for|look up|for|the|song|songs|singer|artist|movie|film|album|gaana|gaane|gana)(?=\s)/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function regionOf(text) {
  for (const [region, re] of REGION_WORDS) if (re.test(text)) return region;
  return 'any';
}

function discoverQuery(text) {
  return ` ${text} `
    .replace(/\s(find|discover|search for|search|dhundo|dhoondo|dhoondho|khojo|dikhao|me|for me|mere liye|some|kuch|new|latest|recent|naye|naya|nayi|fresh|songs?|gaane|gane|music|releases?|tracks?|please|the)(?=\s)/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function playQuery(text) {
  let q = ` ${text} `;
  for (const w of [...PLAY_WORDS, 'i am in the mood for', 'im in the mood for', 'in the mood for', 'i want to listen to', 'i want to hear', 'i want', 'can you', 'could you', 'mujhe', 'sunna hai', 'sunna', 'hai', 'koi', 'kuch', 'aaj', 'abhi', 'today', 'right now', 'some', 'karo', 'kar do', 'kardo', 'kijiye']) {
    q = q.replace(new RegExp(`\\s${normalize(w)}\\s`, 'gu'), ' ');
  }
  // "Atif Aslam ke songs" → "Atif Aslam songs".
  q = q.replace(/\s(ke|ki|ka|wale|waale)\s(?=(songs?|gaane|gane|gaana|gana|hits)\s)/gu, ' ');
  return q.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} input
 * @returns {{intent: string, params: object, utterance: string, language: 'hi'|'en'|'hinglish'}}
 */
export function parseCommand(input) {
  const utterance = String(input ?? '').trim().slice(0, 300);
  const normalized = normalize(utterance);
  const text = stripWake(normalized);
  const hadWake = text !== normalized.replace(POLITE, ' ').replace(/\s+/g, ' ').trim();
  const language = /[ऀ-ॿ]/u.test(utterance)
    ? 'hi'
    : /\b(bajao|chalao|sunao|gaane|gaana|agla|pichla|awaaz|kam|karo|kuch|ke|wale)\b/u.test(text)
      ? 'hinglish'
      : 'en';

  const command = (intent, params = {}) => {
    const result = { intent, params, utterance, language };
    const { valid, errors } = validateCommand(result);
    return valid ? result : { intent: 'unknown', params: { reason: errors.join('; ') }, utterance, language };
  };

  if (!text) return command(hadWake ? 'wake' : 'help');
  if (/(what can you do|help|kya kar sakte|madad|मदद)/u.test(text)) return command('help');

  // Conversation
  if (STOP.test(text)) return command('stop');
  if (NOW_PLAYING.test(text)) return command('nowPlaying');
  const ordinal = text.match(ORDINAL_PHRASE);
  if (ordinal) {
    const index = ordinal[1] ? Number(ordinal[1]) - 1 : ORDINALS[ordinal[2]];
    if (index === -1) return command('playIndex', { index: 49 }); // "the last one": clamped to the list by the client
    if (index >= 0 && index < 49) return command('playIndex', { index });
  }
  if (/^(play )?(this|yeh|ye|is)( song| one| gaana| gana)?( (play|bajao|chalao))?$/u.test(text)) return command('resume');

  // Playlists and the queue
  for (const re of ADD_TO_PLAYLIST) {
    const m = text.match(re);
    if (!m) continue;
    const name = playlistName(m[1]);
    if (LIKED_NAMES.test(name)) return command('like');
    return command('addToPlaylist', name ? { name } : {});
  }
  for (const re of REMOVE_FROM_PLAYLIST) {
    const m = text.match(re);
    if (m) return command('removeFromPlaylist', playlistName(m[1]) ? { name: playlistName(m[1]) } : {});
  }
  for (const re of QUEUE) {
    const m = text.match(re);
    if (m && !/^(this|it|yeh|ye)$/u.test(m[1])) return command('queue', { query: playQuery(m[1]).slice(0, 200) || m[1].slice(0, 200) });
  }
  if (FAVOURITES_PLAY.test(text) && (has(text, PLAY_WORDS) || /\b(my|mere|meri|mera)\b/u.test(text)) && !/\b(add|save|daalo|dalo)\b/u.test(text)) {
    return command('play', { query: 'favourites' });
  }

  if (SIMILAR.test(text)) return command('similar');
  if (RECOMMEND.test(text)) {
    // "Recommend some sad songs" is a request with a topic; "recommend something" is not.
    const topic = text.replace(RECOMMEND_FILLER, ' ').replace(/\s+/g, ' ').trim();
    return topic ? command('play', { query: topic.slice(0, 200) }) : command('recommend');
  }
  if (!has(text, PLAY_WORDS) && MOOD_CUE.test(text) && !/\b(songs?|gaane|gane|gaana|gana|music|for|sunna|sunni|sunao|suno|listen|hear|chahiye)\b/u.test(text) && text.split(' ').length <= 8) {
    const mood = moodOf(text);
    if (mood) return command('mood', { mood });
  }
  if (/^(search|look up)\b/u.test(text) && !NEW_WORDS.test(text) && regionOf(text) === 'any') {
    const query = searchQuery(text);
    if (query) return command('search', { query: query.slice(0, 200) });
  }
  if (MY_PLAYLIST.test(text) && !/\b(create|make|build|new|banao|bana)\b/u.test(text)) {
    const name = text
      .replace(/\b(play|bajao|chalao|lagao|sunao|my|mera|meri|mere|playlist|wala|waala|the|please)\b/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return command('playPlaylist', name ? { name: name.slice(0, 80) } : {});
  }
  if (DISCOVER_VERB.test(text) || (NEW_WORDS.test(text) && /\b(songs?|gaane|gane|releases?|music)\b/u.test(text) && !has(text, PLAY_WORDS))) {
    const query = discoverQuery(text);
    return command('discover', { query: query.slice(0, 200), region: regionOf(text), sort: NEW_WORDS.test(text) ? 'recent' : 'relevance' });
  }

  // Volume & mute
  if (/\bunmute\b/u.test(text)) return command('mute', { enabled: false });
  if (/\bmute\b/u.test(text) || has(text, ['chup', 'awaaz band', 'आवाज़ बंद'])) return command('mute', { enabled: true });
  const level = text.match(/(?:volume|awaaz|sound)\D{0,10}(\d{1,3})\s*(?:percent|%)?/u);
  if (level) return command('volume', { direction: 'set', level: Math.min(100, Number(level[1])) / 100 });
  if (has(text, VOLUME_WORDS) || /\b(louder|softer|quieter)\b/u.test(text)) {
    if (has(text, DOWN_WORDS)) return command('volume', { direction: 'down' });
    if (has(text, UP_WORDS)) return command('volume', { direction: 'up' });
  }
  // "Thoda dheere karo" / "zara tez karo" with no word for volume.
  if (/^(thoda |zara |jara )?(dheere|dhire|dheema|dheemi|halka|kam)( (karo|kar do|kardo|kijiye))?$/u.test(text) && text !== 'kam') return command('volume', { direction: 'down' });
  if (/^(thoda |zara |jara )?(tez|zor se|zyada|jyada|unchi)( (karo|kar do|kardo|kijiye))?$/u.test(text)) return command('volume', { direction: 'up' });

  // Transport
  if (has(text, ['shuffle', 'mix it up', 'shuffle karo'])) {
    return command('shuffle', { enabled: !/\b(off|band|stop|disable)\b/u.test(text) });
  }
  if (/\b(repeat|loop|dobara|dubara|फिर से)\b/u.test(text) && !has(text, PLAY_WORDS.filter((w) => w !== 'start'))) {
    if (/\b(off|stop|band|disable|no)\b/u.test(text)) return command('repeat', { mode: 'off' });
    if (/\b(all|playlist|queue|sab)\b/u.test(text)) return command('repeat', { mode: 'all' });
    return command('repeat', { mode: 'one' });
  }
  if (has(text, NEXT_WORDS) && text.split(' ').length <= 4) return command('next');
  if (has(text, PREV_WORDS) && text.split(' ').length <= 4) return command('previous');
  if (has(text, RESUME_WORDS) && text.split(' ').length <= 4) return command('resume');
  if (has(text, PAUSE_WORDS) && text.split(' ').length <= 4) return command('pause');

  // Library
  if (/(favourite|favorite|like this|love this|pasand|पसंद)/u.test(text) && !/^play\b/u.test(text)) return command('like');
  if (/\b(playlist)\b/u.test(text) && /\b(create|make|build|new|banao|bana do|banado|बनाओ)\b/u.test(text)) {
    const theme = text
      .replace(/\b(create|make|build|a|an|new|my|me|for|playlist|banao|bana|do|ek|please|of|with|songs|gaane)\b/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const name = theme ? `${theme.replace(/\b\w/g, (c) => c.toUpperCase())} by SK` : 'My SK Mix';
    return command('createPlaylist', { name: name.slice(0, 80), query: theme });
  }
  if (/(recently played|recent songs|recent tracks|my history|jo abhi suna|pichle gaane|haal hi)/u.test(text)) return command('playRecent');

  // Play requests: "play X", "X bajao", "kuch sad sunao", "something beautiful"
  if (has(text, PLAY_WORDS) || /\b(something|anything|i want to (listen|hear))\b/u.test(text)) {
    const query = playQuery(text);
    if (!query) return command('resume');
    return command('play', { query: query.slice(0, 200) });
  }

  // Bare transport words
  if (has(text, NEXT_WORDS)) return command('next');
  if (has(text, PREV_WORDS)) return command('previous');
  if (has(text, PAUSE_WORDS)) return command('pause');

  // Anything else is treated as a request to find music.
  return command('play', { query: (playQuery(text) || text).slice(0, 200) });
}
