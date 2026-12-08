# SK voice assistant and the "Hey SK" wake word

This document describes what the SK voice assistant does today, what a browser allows, and what a native app would need for a true always-on wake word. It is written for engineers working on SK and for anyone deciding whether to fund the native work.

## What works today (web)

| Capability | How | Status |
| --- | --- | --- |
| Tap to talk | Web Speech API (`SpeechRecognition`), English (India) or Hindi | Works in Chrome, Edge, Samsung Internet and Safari 14.1+. Firefox has no speech recognition. |
| Hindi, Hinglish and English commands | On-device intent parser (`packages/music-engine/src/assistant/intentParser.js`) | Tested by unit tests |
| Follow-up questions | `dialogue.js`: "Play Arijit Singh" asks "romantic, latest or popular?"; "play the second one", "add it to favourites" use the last answer | Tested by unit and component tests |
| Spoken replies | `speechSynthesis` (device voices), Devanagari replies use a Hindi voice | Depends on the voices installed on the device |
| Interrupting SK | Any new request, or the "Stop speaking" button, cancels speech | Works |
| "Hey SK" hands-free | Continuous recognition while the tab is open and visible; the wake phrase is detected in the transcript | Works in Chrome and Edge on desktop and Android while the tab is in front. See limits below. |
| Text fallback | The same assistant from the keyboard | Always available |

### How hands-free works

1. The listener turns on **Hands-free "Hey SK"** in SK AI. The first time, SK explains that the microphone stays on and that the browser's speech service hears what is said, and asks for consent.
2. `services/voice/handsFree.js` runs `SpeechRecognition` with `continuous = true` only while all of these hold: hands-free is on, consent was given, the admin flag for voice is on, and the document is visible.
3. Each final sentence is checked by `detectWakePhrase()` (`packages/music-engine/src/assistant/wakeWord.js`). The phrase must open the sentence ("SK", "Hey SK", "OK SK", "एसके", and the ways recognisers spell it: "S K", "esk", "ess kay"). Ordinary conversation is discarded at once and is never stored.
4. "Hey SK, play Tum Hi Ho" runs the command immediately. "Hey SK" alone wakes SK for 8 seconds and the next sentence is the command.
5. While SK speaks, recognition is suspended so SK never hears itself. When SK asks a question, the next sentence is taken as the answer without the wake phrase.
6. A visible indicator in the top bar shows Listening, Awake, Speaking or Paused, and turns hands-free off with one tap.
7. Microphone errors ("not-allowed", no microphone, unsupported) switch hands-free off with a plain explanation. Silence or network drops restart recognition with back-off.

## Why the web cannot do a true always-on wake word

- **Background and lock screen.** Browsers stop the microphone when the tab is hidden or the screen locks. SK pauses hands-free and resumes it when the tab is visible again. No web API keeps listening in the background, and SK does not try to work around this.
- **Not on-device.** Chrome and Edge send microphone audio to their vendors' speech services while recognition runs. That is acceptable for tap-to-talk, but for continuous listening the listener has to know it, which is why the consent text says so. Safari on iOS uses on-device recognition for some languages, but iOS Safari ends continuous recognition after a short time.
- **Battery.** Continuous cloud recognition uses the network and battery; it is meant for a session at a desk or in a car, not all day.
- **No custom wake-word engine in the browser.** On-device engines (Picovoice Porcupine, openWakeWord) can run in WebAssembly, but they still stop when the tab is hidden, and Porcupine needs a commercial licence key. Adding one would improve privacy (no audio leaves the device until the wake word) but would not fix background listening.

## What a native app needs (not built)

A true "Hey SK" that works with the screen off needs a native app. The plan below is documented, not implemented.

### Android

- A **foreground service** of type `microphone` with a persistent notification ("SK is listening for Hey SK"). Android 14+ requires the type and the `FOREGROUND_SERVICE_MICROPHONE` permission, and the service must start while the app is visible.
- An **on-device wake-word engine**: Picovoice Porcupine (custom "Hey SK" keyword trained in Picovoice Console; commercial licence) or openWakeWord (Apache 2.0; needs a custom model trained on "Hey SK" samples in English and Hindi accents).
- After the wake word, hand audio to Android `SpeechRecognizer` (on-device where available) or a server ASR, then run the same intent parser.
- Playback through **Media3 / ExoPlayer** with a `MediaSessionService`, so lock-screen controls, Bluetooth and Android Auto work. Only direct audio sources (licensed audio, Apple previews) can play in the background; the YouTube player cannot, by YouTube's terms.
- Play Store review requires a clear disclosure for background microphone use.

### iOS

- iOS does **not** allow third-party apps to listen for a custom wake word in the background. A wake word works only while the SK app is in the foreground.
- The supported route is **Siri**: App Intents / SiriKit media intents ("Hey Siri, play Arijit Singh on SK Music"). This needs an Apple Developer account and the app's own playback via `AVAudioSession` (`.playback` category) and `MPNowPlayingInfoCenter`.

### Suggested stack

React Native (Expo with a development build) sharing `@sk/music-engine`, `@sk/api-contracts` and `@sk/shared`; `react-native-track-player` for background audio; a native module for Porcupine or openWakeWord on Android; App Intents on iOS. See `apps/mobile/README.md`.

### What is needed from the owner before native work can start

- Picovoice account and licence (or a decision to use openWakeWord and record training samples).
- Apple Developer Program and Google Play Console accounts.
- Real Android and iOS devices for testing: background audio, lock screen, Bluetooth and battery cannot be verified in an emulator or a desktop browser.

## Privacy

- Nothing is recorded or stored by SK. Transcripts that do not start with the wake phrase are discarded in the browser.
- Commands that are run appear in the SK AI conversation like typed ones, and stay on the device unless the listener is signed in and syncs.
- The consent notice names the browser's speech service, which is outside SK's control.
- Hands-free is off by default, can be turned off from the indicator at any time, and switches itself off on any microphone error.

## Testing

- Unit: `packages/music-engine/test/assistant.test.js` (wake phrase, intents, follow-up questions) and `apps/web/src/services/voice/handsFree.test.js` (listening only while visible, suspension while speaking, error handling).
- Component: `apps/web/src/features/assistant/voice.test.jsx` (consent, live transcript, spoken command).
- **Needs real-device testing:** microphone permission prompts, recognition accuracy for Hindi and Hinglish, the speaking voice on each phone, and the pause and resume when the screen locks. These cannot be verified in automated browsers, which have no real microphone.
