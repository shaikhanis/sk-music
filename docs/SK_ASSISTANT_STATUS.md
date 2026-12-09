# SK assistant: status

SK understands English, Hindi (Devanagari) and Hinglish with its **own rule-based parser**: `packages/music-engine/src/assistant/intentParser.js`. It runs in the browser and needs **no AI service, no key and no fee**. The optional OpenAI interpreter is a paid service, so it stays off under the zero-budget rule, and every command below works without it.

Status labels follow the final implementation report.

## The example conversation from the brief

| You say | SK understands | SK answers or does | Status |
| --- | --- | --- | --- |
| "Hey SK" | wake | "Yes, I'm listening. What would you like to hear?" (Hinglish: "Haan, main sun raha hoon. Kya sunna hai?") | COMPLETED AND VERIFIED (unit and component tests) |
| "Mood thoda sad hai" | mood: sad | "Samajh gaya. Emotional Bollywood gaane sunenge, ya kuch shaant?" with quick replies *Emotional Bollywood*, *Peaceful music*, *Ghazals*. The answer ("peaceful", "the second one", "haan") plays that choice. | COMPLETED AND VERIFIED (unit tests) |
| "Atif Aslam ke songs play karo" | play "atif aslam songs" | Plays Atif Aslam: SK's own songs first, then newer songs found online (each resolved to a full song on tap; a labelled preview only as the last resort) | COMPLETED AND VERIFIED (unit tests); online part needs Apple's API |
| "Next song" | next | Next in the queue | COMPLETED AND VERIFIED |
| "Volume kam karo" | volume down | Lowers the volume and says the new level ("Awaaz ab …% hai.") | COMPLETED AND VERIFIED |
| "Mere favourite songs play karo" | play favourites | Plays Liked Songs, or explains how to like a song if the list is empty | COMPLETED AND VERIFIED (unit tests) |

## Commands

| Command | Examples | Status |
| --- | --- | --- |
| Play | "play Kesariya", "Arijit ke sad gaane bajao", "I'm in the mood for romantic songs", "play Korean songs", "play the India chart", "play free lofi music" | COMPLETED AND VERIFIED |
| Pause, resume, stop | "pause", "ruko", "resume", "band karo" | COMPLETED AND VERIFIED |
| Next, previous | "next song", "agla gaana", "pichla" | COMPLETED AND VERIFIED |
| Volume, mute | "volume kam karo", "thoda dheere", "zara tez karo", "volume 40", "mute" | COMPLETED AND VERIFIED |
| Search song, singer, movie, album | "search singer Shreya Ghoshal", "search movie Rockstar", "search for kesariya" | COMPLETED AND VERIFIED. Answers with a numbered list of 5 and a *See all results* link; "play the second one" plays from it. |
| Play favourites | "play my favourites", "favourite gaane bajao" | COMPLETED AND VERIFIED |
| Like | "like this song", "add this to favourites" | COMPLETED AND VERIFIED |
| Create playlist | "create playlist road trip" | COMPLETED AND VERIFIED |
| Add to playlist | "add this song to road trip", "yeh gaana road trip mein daalo" | COMPLETED AND VERIFIED (parser and dialogue unit tests). Creates the playlist if it does not exist; asks which one when several names match. |
| Remove from playlist | "remove this song from road trip", "is gaane ko road trip se hatao" | COMPLETED AND VERIFIED (parser unit tests) |
| Queue | "add kesariya to the queue", "queue tum hi ho" | COMPLETED AND VERIFIED (parser unit tests) |
| Recommend | "recommend songs", "kuch accha sunao", "surprise me" | COMPLETED AND VERIFIED. Uses your listening history when there is one, otherwise a mix for the time of day. |
| Mood discovery | "I am feeling low", "aaj mood accha hai", "thak gaya hoon" | COMPLETED AND VERIFIED. Asks a follow-up question, then plays. |
| Explain the current song | "what song is this", "who sings this", "kisne gaaya", "which movie is this from" | COMPLETED AND VERIFIED. Title, artists, film or album, year, and where it plays from. |
| Similar songs | "play something similar" | COMPLETED AND VERIFIED |
| New releases by region | "find new Pakistani songs" | COMPLETED AND VERIFIED |
| Any song by name, beyond every catalogue | "Zqx chalao", "play <any song>" | COMPLETED AND VERIFIED (e2e with recorded API answers). Found on YouTube through `/api/youtube/resolve` and played in this page's official player (YouTube ads may play). If it can't be found, SK says so in plain words (*I couldn’t find a full version of that song right now…*); setup hints appear only in the admin console. |
| Seek | "forward 30 seconds", "rewind 10 seconds", "10 second peeche karo", "thoda aage" | COMPLETED AND VERIFIED (unit tests) |
| Restart / play again | "restart", "play it again", "shuru se bajao", "dobara bajao", "फिर से बजाओ" | COMPLETED AND VERIFIED (unit tests) |
| Play next, clear queue | "play Kesariya next", "kesariya iske baad bajao", "clear queue", "queue khali karo" | COMPLETED AND VERIFIED (unit tests) |
| Same singer | "next song by the same singer", "isi singer ka aur gaana" | COMPLETED AND VERIFIED (unit tests) |
| Navigation | "open settings", "settings kholo", "show my playlists", "Arijit Singh ka page kholo", "go to search" | COMPLETED AND VERIFIED (unit tests) |
| Hero / heroine songs, years, genres | "Shah Rukh Khan ke gaane", "2010 hits", "Punjabi hits", "ghazals sunao", "old classics", "sleep songs" | COMPLETED AND VERIFIED (unit tests) |
| "Did you say …?" | A misheard name ("kesaria", "arjit singh") is matched by fuzzy similarity; a likely match is confirmed by voice ("haan" / "nahi") or the Yes/No buttons | COMPLETED AND VERIFIED (unit tests) |

**Hinglish and Hindi synonyms** the parser knows include: chalao / laga do / baja do / bajao / sunao / play kar do / start karo (play); agla / next / aage (next); pichla / peeche (previous); roko / ruko / pause (pause); band karo (stop); awaaz badhao / zyada karo (louder); awaaz kam karo / dheere karo (quieter); gaana / geet / song. Devanagari and romanised input both work.

All parser outputs are checked against the shared command schema (`packages/api-contracts/src/command.js`), so the parser can only produce known intents with valid parameters.

## Where SK AI lives (December 2026)

- **Phones:** the **SK AI** tab (fourth of Home, Search, Library, SK AI) opens the full SK AI page with the mic and text box. **Large screens:** the *Ask SK* button in the top bar opens the assistant sheet; **K** opens it anywhere.
- **Plain language:** replies no longer mention providers, catalogues, keys or quotas, and the technical `intent:` label under each reply was removed. Every command is still validated against the shared schema before it runs.
- **Unchanged:** all commands below, "Hey SK" hands-free mode, quick replies and the "SK heard" chip.

## Voice

| Feature | Status | Notes |
| --- | --- | --- |
| Tap to talk (microphone button) | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED | Uses the browser's free speech recognition (Web Speech API). Chrome and Edge send the audio to Google or Microsoft to transcribe it, and the consent notice says so. Firefox has no speech recognition, and SK says so. Automated tests use a stand-in that fires the browser's events; no real microphone was tested. |
| Keyboard | COMPLETED AND VERIFIED | Press **K** anywhere (outside a text box) to open SK with its text box ready, or use the SK AI page. Every command works typed. |
| Spoken replies | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED | Device voices (`speechSynthesis`). The Hindi voice depends on the phone. |
| Listening indicator | COMPLETED AND VERIFIED | Top bar shows Listening, Awake, Speaking or Paused, and one tap turns hands-free off. The assistant sheet and the hands-free listener load only when used (smaller first download). |
| "SK heard" chip | COMPLETED AND VERIFIED (build and lint; component behaviour by e2e) | After a spoken command the top bar shows what SK heard and what it did, for 8 seconds. |
| Wake phrases | COMPLETED AND VERIFIED (unit tests) | "Hey SK", "OK SK", "SK suno", "हे एसके सुनो". |
| Hindi and Hinglish recognition accuracy | IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED | Needs real speech on a real phone. |

## The "Hey SK" wake word: honest assessment

**Status: PARTIALLY IMPLEMENTED. An always-on wake word is NOT POSSIBLE WITH CURRENT FREE INFRASTRUCTURE in a web app.**

- **What works:** with **Hands-free "Hey SK"** turned on, SK listens continuously **while its tab is open and on screen**. A sentence that starts with "Hey SK", "OK SK" or "एसके" (and the ways recognisers spell it) runs the command. Other speech is discarded at once and never stored.
- **What cannot work in a browser:**
  - Browsers stop the microphone when the tab is hidden or the phone locks, so "Hey SK" does not work in the background or with the screen off. No web API changes this, and SK does not try to work around it.
  - Continuous listening in Chrome sends audio to Google's speech service for as long as hands-free is on. That is why it is off by default and asks for consent.
- **Why not an on-device engine:** Picovoice Porcupine needs a commercial licence key (paid). openWakeWord is free, but needs a custom "Hey SK" model trained on recorded samples, and it still stops when the tab is hidden.
- **A true always-on wake word** needs a native Android app with a microphone foreground service and an on-device engine. On iPhone, only Siri can do it ("Hey Siri, play … on SK Music"). That is out of scope for this phase; see [VOICE_AND_WAKE_WORD.md](VOICE_AND_WAKE_WORD.md).

**Fallbacks that always work:** the microphone button (tap to talk), typing, quick-reply buttons on every question SK asks, and the **Talk to SK** shortcut on the installed app's icon (long-press the icon on Android).

## Tests

- `packages/music-engine/test/voice.test.js`: a 108-phrase phrasebook in English, Hindi and Hinglish (each must parse and pass the schema), schema rejections, fuzzy matching of misheard names, and the "Did you say …?" confirmation.
- `apps/web/e2e/youtube-fallback.spec.js`: a request for a song no catalogue knows plays from YouTube in the same page (no new tab); free audio shows "Ad-free"; with YouTube search not set up SK answers in plain words (no setup jargon).
- `packages/music-engine/test/assistant.test.js`: wake phrase, every intent above, the brief's conversation, follow-up questions (mood choice, playlist choice), and schema validity. Rules only; no AI service.
- `packages/music-engine/test/engine.test.js`: "Arijit Singh old songs" plays his earliest songs and says that nothing matched exactly.
- `apps/web/src/app/routes.test.jsx`, `apps/web/src/features/assistant/voice.test.jsx`: commands through the real UI, with a mocked speech recogniser.
- `apps/web/e2e/player.spec.js`: a typed Hinglish command in Chromium. `apps/web/e2e/voice.spec.js`: tap to talk with a mocked speech recogniser (no real microphone).

## Known gaps

- Fuzzy matching covers SK's own songs, singers, films and actors. A name heard very differently from any of them falls back to the online search, then YouTube.
- The browser's recogniser listens in one language at a time (Settings: en-IN or hi-IN). en-IN handles most Hinglish; switch to hi-IN for Devanagari.
- Safari and iOS speech recognition is weaker and may need a tap every time; typing always works.
- A mood said together with a play word ("sad songs bajao") plays directly instead of asking a follow-up question. This is deliberate: a direct request is answered directly.
- Pakistan has no iTunes chart. When a listener in Pakistan asks for the charts, SK says so and plays the India chart.
