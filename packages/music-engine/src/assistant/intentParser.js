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

const PLAY_WORDS = ['play', 'play kar', 'play karo', 'play kar do', 'bajao', 'baja', 'bajaa', 'baja do', 'bajado', 'chalao', 'chala do', 'chalado', 'sunao', 'sunaao', 'suna do', 'sunado', 'lagao', 'laga do', 'lagado', 'put on', 'start', 'start karo', 'shuru karo', 'बजाओ', 'सुनाओ', 'चलाओ', 'लगाओ', 'बजा दो', 'लगा दो', 'सुना दो'];
const PAUSE_WORDS = ['pause', 'ruko', 'roko', 'rok do', 'rokdo', 'ruk jao', 'band karo', 'band kar do', 'hold', 'रोको', 'रुको', 'बंद करो'];
const RESUME_WORDS = ['resume', 'continue', 'unpause', 'phir se chalao', 'chalu karo', 'chalu', 'wapas chalao', 'जारी रखो', 'फिर से चलाओ'];
const NEXT_WORDS = ['next', 'skip', 'agla', 'agle', 'aage', 'next song', 'अगला', 'आगे'];
const PREV_WORDS = ['previous', 'prev', 'go back', 'back', 'pichla', 'pichhla', 'peeche', 'last song', 'पिछला', 'पीछे'];
const DOWN_WORDS = ['lower', 'decrease', 'reduce', 'down', 'softer', 'quieter', 'kam', 'dheere', 'dhire', 'halka', 'कम', 'धीमे', 'धीरे'];
const UP_WORDS = ['raise', 'increase', 'up', 'louder', 'badhao', 'badha do', 'tez', 'zor se', 'unchi', 'zyada', 'jyada', 'ज़्यादा', 'ज्यादा', 'बढ़ाओ', 'तेज़'];
const VOLUME_WORDS = ['volume', 'sound', 'awaaz', 'awaz', 'aawaz', 'आवाज़', 'आवाज'];

// Alexa-style controls (voice assistant upgrade).
const WAKE_ONLY = /^(suno|sunno|suniye|listen|सुनो|सुनिए)$/u;
const YES = /^(yes|yeah|yep|yup|haan|han|ha|haa|haan ji|ji haan|ji|correct|sahi|sahi hai|bilkul|right|exactly|haan wahi|हाँ|हां|हाँ जी|जी)( please| ji| bhai)?$/u;
const NO = /^(no|nope|nahi|nahin|nahi nahi|na|naa|galat|wrong|not that|nahi yaar|नहीं|ना|गलत)$/u;
const SEEK_UNIT = /(\d{1,3})\s*(seconds?|secs?|sec|second|sekand|s|minutes?|mins?|min|minute|मिनट|सेकंड)(?=\s|$)/u;
const SEEK_FWD = /(^|\s)(forward|fast forward|skip ahead|ahead|aage|aage badhao|aage karo|आगे)(\s|$)/u;
const SEEK_BACK = /(^|\s)(rewind|back|backward|go back|peeche|piche|pichhe|peeche karo|पीछे)(\s|$)/u;
const SEEK_BARE = /^(fast forward|skip ahead|thoda aage( karo| badhao)?|aage badhao|rewind|thoda peeche( karo)?|peeche karo)$/u;
const RESTART = /^(restart|restart (the |this )?(song|track)|start over|start again|from the (start|beginning)|play (it|this|that|the song|this song) again|play again|once more|one more time|replay|ek baar (aur|phir)( (bajao|chalao|sunao|lagao))?|shuru se( (bajao|chalao|lagao|sunao))?|(isko |ise |ye |yeh )?(dobara|dubara) (bajao|chalao|sunao|lagao)|phir se (bajao|sunao|lagao)|फिर से बजाओ|दोबारा बजाओ)$/u;
const CLEAR_QUEUE = /^((clear|empty|reset)( the| my)? queue|queue (clear|khali|saaf) (karo|kar do|kardo)|queue khali|clear queue|क्यू खाली करो)$/u;
const PLAY_NEXT = [
  /^(?:play|bajao|chalao|lagao|sunao|queue) (.+?) (?:next|after this|iske baad)$/u,
  /^(.+?) (?:next|iske baad|uske baad|after this) (?:play|bajao|chalao|lagao|sunao)(?: (?:karo|kar do|kardo))?$/u,
  /^(?:iske baad|after this) (.+?) (?:play|bajao|chalao|lagao|sunao)(?: (?:karo|kar do|kardo))?$/u,
  /^play next (.+)$/u,
];
const SAME_ARTIST = /(same (singer|artist)|isi (singer|artist|gayak|gaayak)( ka| ke| ki)?|(this|is|iss) (singer|artist) (ka|ke|ki) (aur|agla|doosra|dusra)|more (songs )?(from|by) (this|the same) (singer|artist)|(another|next) (song|one) (by|from) (this|the same|same) (singer|artist))/u;
const SINGER_Q = /(who (sings|sang|is singing) (this|it)|who is (the )?singer|singer kaun|kisne (gaaya|gaya|gayi|gaayi)|kaun (gaa|ga) raha|कौन गा रहा|किसने गाया)/u;
const MOVIE_Q = /(which (movie|film) is (this|it)( song)? from|(this|the) song is from which (movie|film)|(ye|yeh) (gaana|gana|song) kis (film|movie) (ka|se) hai|kis (film|movie) ka (gaana|gana|song) hai|kaunsi (film|movie) ka hai|किस फिल्म)/u;
const NAV_VERB = /^(open|go to|show( me)?|take me to|navigate to)\s|\s(kholo|khol do|kholiye|dikhao|dikha do|pe jao|par jao|पर जाओ|खोलो|दिखाओ)$/u;
const NAV_PAGES = [
  ['home', /^(home|home page|ghar|homepage|होम)$/u],
  ['search', /^(search|search page|khoj)$/u],
  ['explore', /^(explore|browse|explore page)$/u],
  ['library', /^((my |meri |mera )?library)$/u],
  ['playlists', /^((my |meri |mere )?playlists?( list)?|playlist list)$/u],
  ['liked', /^((my |meri |mere )?(liked songs|liked|favou?rites?|pasand ke gaane))$/u],
  ['history', /^((my |meri )?(history|recently played|listening history))$/u],
  ['settings', /^(settings?|setting page|settings page|preferences|सेटिंग्स?)$/u],
  ['queue', /^((the |my )?queue|up next)$/u],
  ['free', /^(free music|free songs)$/u],
  ['actors', /^(heroes|actors|heroines|hero list|stars)$/u],
  ['assistant', /^(assistant|sk ai|sk assistant)$/u],
];

function navigation(text) {
  if (!NAV_VERB.test(text)) return null;
  const target = text
    .replace(/^(open|go to|show me|show|take me to|navigate to)\s+/u, '')
    .replace(/\s+(kholo|khol do|kholiye|dikhao|dikha do|pe jao|par jao|पर जाओ|खोलो|दिखाओ)$/u, '')
    .replace(/^the\s+/u, '')
    .trim();
  for (const [page, re] of NAV_PAGES) if (re.test(target)) return { page };
  // "Arijit Singh ka page", "singer Arijit Singh", "Arijit Singh page", "movie Rockstar"
  const named = target.match(/^(?:(singer|artist|movie|film)\s+)?(.+?)(?:\s+(?:ka|ki|ke))?(?:\s+(page|profile))?$/u);
  if (named && (named[1] || named[3]) && named[2].length >= 2) return { page: /movie|film/u.test(named[1] ?? '') ? 'movie' : 'artist', query: named[2].slice(0, 200) };
  return null;
}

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
  // Longest first, so "baja do" goes before "baja" and leaves no stray "do".
  const words = [...PLAY_WORDS, 'i am in the mood for', 'im in the mood for', 'in the mood for', 'i want to listen to', 'i want to hear', 'i want', 'can you', 'could you', 'mujhe', 'sunna hai', 'sunna', 'hai', 'koi', 'kuch', 'aaj', 'abhi', 'today', 'right now', 'some', 'karo', 'kar do', 'kardo', 'kijiye'].sort((a, b) => b.length - a.length);
  for (const w of words) {
    q = q.replace(new RegExp(`\\s${normalize(w)}\\s`, 'gu'), ' ');
  }
  // "kuch sad sa lagao" → "sad"; "kesariya gaana bajao" → "kesariya". English "song" stays:
  // it is part of many titles ("Love Song").
  q = q.replace(/\s(sa|si|se wala|wala|waala|vala)(?=\s)/gu, ' ').replace(/\s(gaana|gana|geet)\s*$/u, ' ');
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
  if (hadWake && WAKE_ONLY.test(text)) return command('wake'); // "SK suno"
  if (/(what can you do|help|kya kar sakte|madad|मदद)/u.test(text)) return command('help');
  if (YES.test(text)) return command('confirm', { answer: 'yes' });
  if (NO.test(text)) return command('confirm', { answer: 'no' });

  // Conversation
  if (STOP.test(text)) return command('stop');
  if (SINGER_Q.test(text)) return command('nowPlaying', { aspect: 'singer' });
  if (MOVIE_Q.test(text)) return command('nowPlaying', { aspect: 'movie' });
  if (NOW_PLAYING.test(text)) return command('nowPlaying', { aspect: 'song' });

  // Seeking, restarting, the queue and the page
  const unit = text.match(SEEK_UNIT);
  if (unit && (SEEK_FWD.test(text) || SEEK_BACK.test(text)) && text.split(' ').length <= 7) {
    const amount = Math.min(600, Number(unit[1]) * (/^(m|मि)/u.test(unit[2]) ? 60 : 1));
    if (amount > 0) return command('seek', { seconds: SEEK_BACK.test(text) && !SEEK_FWD.test(text) ? -amount : amount });
  }
  if (SEEK_BARE.test(text)) return command('seek', { seconds: /(rewind|peeche)/u.test(text) ? -10 : 10 });
  if (RESTART.test(text)) return command('restart');
  if (CLEAR_QUEUE.test(text)) return command('clearQueue');
  const nav = navigation(text);
  if (nav) return command('navigate', nav);
  if (SAME_ARTIST.test(text)) return command('sameArtist');
  for (const re of PLAY_NEXT) {
    const m = text.match(re);
    if (m && !/^(song|track|gaana|gana|one|wala|the next song)$/u.test(m[1])) return command('playNext', { query: (playQuery(m[1]) || m[1]).slice(0, 200) });
  }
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
