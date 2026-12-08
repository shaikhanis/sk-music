# apps/mobile — SK mobile app (Phase 10: foundation only)

No mobile code exists yet. This is the plan the code will follow.

## Approach

- **React Native with Expo**, sharing `@sk/shared`, `@sk/api-contracts` and the search and recommendation parts of `@sk/music-engine`.
- **Same API:** `/api/v1` as the web app. Accounts, library sync, family groups and notifications work unchanged.
- **Tokens:** the refresh token in the iOS Keychain or Android Keystore (`expo-secure-store`), the access token in memory. Mobile clients send the refresh token in a header instead of a cookie; the API needs a small addition for that (a separate, rate-limited refresh endpoint for native clients).
- **Playback:** only through each provider's licensed player. YouTube in an embedded player that stays visible (no background audio, per YouTube policy); licensed direct audio may use background playback with system media controls.
- **Voice:** platform speech recognition (`expo-speech-recognition` or native modules) feeding the same command schema and server interpreter.
- **Push notifications** for family invitations, after an explicit opt-in.
- **No secrets in the app bundle.** Provider and AI keys stay on the server.

## Background playback and "Hey SK" (why a native app is needed)

The web app cannot keep the microphone or a YouTube video running with the screen off. What it does instead is described in [docs/VOICE_AND_WAKE_WORD.md](../../docs/VOICE_AND_WAKE_WORD.md) and [docs/KNOWN-LIMITATIONS.md](../../docs/KNOWN-LIMITATIONS.md). A native app adds:

- **Background audio for direct sources** (licensed audio, Apple previews) with `react-native-track-player`: Media3 `MediaSessionService` on Android, `AVAudioSession` `.playback` on iOS. Lock screen, Bluetooth, headset buttons and Android Auto / CarPlay controls come with it.
- **YouTube stays foreground-only** in the native app too (YouTube's terms).
- **Android "Hey SK" with the screen off:** a `microphone` foreground service with a visible notification, running an on-device wake-word engine (Picovoice Porcupine with a custom "Hey SK" keyword, or openWakeWord with a trained model), then on-device `SpeechRecognizer`, then the shared intent parser.
- **iOS:** no third-party background wake word is allowed. Use Siri through App Intents ("Hey Siri, play Arijit Singh on SK Music"); "Hey SK" only while the app is open.

Status: **NOT IMPLEMENTED.** It needs accounts, licences and real devices that this project does not have yet (below).

## Before starting

- Decide on App Store and Play Store accounts and bundle identifiers **(owner)**.
- A wake-word engine: a Picovoice licence, or a decision to train an openWakeWord model (needs recordings of "Hey SK" in Indian English and Hindi accents) **(owner)**.
- Real Android and iOS phones for testing background audio, the lock screen, Bluetooth and battery use.
- Add the native-client refresh endpoint and per-device session labels to the API.
