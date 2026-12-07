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

## Before starting

- Decide on App Store and Play Store accounts and bundle identifiers **(owner)**.
- Add the native-client refresh endpoint and per-device session labels to the API.
