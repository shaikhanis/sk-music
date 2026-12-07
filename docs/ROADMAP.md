# Roadmap

Ordered by what unblocks the most. Items that need the owner's accounts, money or legal approval are marked **(owner)**.

## Next: go live

1. **(owner)** Vercel project settings, a MongoDB Atlas cluster and the environment variables ([DEPLOYMENT.md](DEPLOYMENT.md)).
2. Run the smoke tests in DEPLOYMENT.md against the live URL and record the results in TESTING.md.
3. **(owner)** `YOUTUBE_API_KEY`, then verify catalogue songs end to end. Request a Data API quota increase if usage needs it.
4. **(owner)** Resend domain and key, then verify password-reset email.
5. Watch the first scheduled release sync and review its results in the admin console.

## Soon: hardening for real users

- Shared rate-limit store (for example Upstash Redis) so limits hold across function instances.
- Email verification on registration, and a "new sign-in" notification.
- MFA (TOTP) for admin accounts; Google sign-in (OAuth 2.0 with PKCE). **(owner: OAuth client)**
- Error monitoring (for example Sentry) and uptime checks on `/api/v1/health`, with PII scrubbing.
- Axe accessibility checks in CI; Firefox and WebKit in the e2e matrix; screen-reader passes (NVDA, VoiceOver).
- Content Security Policy reporting endpoint.

## Later: product

- **Personal uploads (Provider C)** **(owner: storage, scanning, copyright process)**: private object storage with signed URLs, file-type and size validation, malware scanning, per-user quotas, and a takedown and complaint workflow. Moderation and complaints in the admin console come with it.
- Server-stored feature flags with an audit trail.
- Licensed metadata source to replace the hand-entered catalogue. **(owner: licensing)**
- Listening-based "trending" from aggregated, anonymised plays.
- Offline-friendly PWA (app-shell caching only; audio stays with providers).

## Mobile (Phase 10)

See [apps/mobile/README.md](../apps/mobile/README.md): React Native (Expo) reusing the shared packages and the same `/api/v1`, with secure token storage and provider-compliant playback.
