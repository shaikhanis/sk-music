# apps/mobile — SK mobile app (later phase, not built yet)

Planned once the Phase 2 API exists, so the mobile app shares accounts, library sync and the music engine contracts.

- React Native (Expo), reusing `@sk/shared`, `@sk/api-contracts` and the engine's search and recommendation logic
- Background audio only through each provider's licensed SDK or player, following the platform's background-play rules and the provider's terms
- System media controls (lock screen, Bluetooth) mapped to the same playback commands the web Media Session uses
- Secure token storage (iOS Keychain, Android Keystore); no secrets in the app bundle

Nothing in this folder ships in Phase 1.
