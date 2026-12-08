# Project status

**As of:** 2026-12-08. "Done" means implemented **and** covered by tests that were actually run. Anything that needs credentials, a deployment or a real device is marked as such. See [TESTING.md](TESTING.md) for the evidence.

## Phases

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Frontend | **Done** | All routes, responsive from 360 to 1920 px, no dead links (34 routes smoke-tested). |
| 2. Real music providers | **Done in code; partly verified live** | 163 of 182 catalogue songs play their verified official YouTube upload with no API key (tested live). The rest need `YOUTUBE_API_KEY`. Jamendo needs `JAMENDO_CLIENT_ID` and was unreachable from this network. |
| 3. Backend and personal accounts | **Done; not yet deployed** | Express + MongoDB API: accounts, sessions and devices, profile, settings, library, playlists, liked songs, history, searches, password reset, data export, account deletion. Web app syncs while signed in. |
| 4. Basic voice assistant | **Done; real speech not machine-tested** | Tap-to-talk with the Web Speech API in English and Hindi: consent, listening animation, live transcript, understanding state, reply, command history, permission and unsupported-browser handling. |
| 5. Advanced AI | **Done in code; needs a key** | With `OPENAI_API_KEY`, the server interprets requests in a strict JSON schema. The server and then the client validate every command, and only fixed actions can run. Without a key, on-device rules are used. |
| 6. Family and social | **Done; not yet deployed** | Family groups, invitations by code or email, notifications, accept and decline, roles (owner, admin, member), shared and collaborative playlists, activity feed, read-only public share links. |
| 7. Admin and catalogue automation | **Mostly done** | Server-enforced admin role: analytics, users (masked), providers and sync runs, catalogue review, audit log. Feature flags are browser-local and labelled. **Moderation and complaints are blocked** on uploads (see below). |
| 8. Hardening | **Done for this scope** | See the security table in [ARCHITECTURE.md](ARCHITECTURE.md). Two real defects were found and fixed this round (reset-link poisoning; microphone blocked by the production header). `npm audit`: 0 vulnerabilities. |
| 9. Deployment | **Live in guest mode** | <https://sk-music-plum.vercel.app> (Vercel project `sk-music`, repository root, deploys on every push to `main`). Pages, security headers and the API function are verified live. Accounts wait on MongoDB Atlas and the environment variables ([DEPLOYMENT.md](DEPLOYMENT.md)). |
| 10. Mobile foundation | **Mobile web improved; native app documented only** | The web app was reworked for phones: a Back button on inner pages, Ask SK full width with Close on screen, the SK AI message box above the tab bar, and *Tap ▶ on the video* on iPhone-style browsers. **Keep playing similar songs**: at the end of the queue SK adds songs like the ones played, liked and not skipped (Settings › Audio). A song the browser paused while the screen was off continues when you return. The full-screen player and the frosted bars were fixed for phones (tested on an emulated Pixel 7). Not yet tested on a real phone. Background and lock-screen play of YouTube is not possible ([KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md)). Native app: [apps/mobile/README.md](../apps/mobile/README.md), no code yet. |

## Working now (tested)

- Guest use of the whole app, with the library kept on the device.
- Accounts: register, sign in, stay signed in across reloads (httpOnly cookie), sign out, sign out other devices, change password, rename, export data, delete the account.
- A signed-in library that follows you to another browser: likes, followed artists, saved albums and films, playlists (order included), history, searches and settings.
- Opt-in copy of a guest library into a new account.
- Forgot and reset password (the email itself needs Resend credentials).
- Family groups with invitations, notifications and roles.
- Shared family playlists with edit rights from the server, and read-only public links (`/shared/<id>`).
- Admin console for admins only, with live data and an audit log.
- Voice input (with a stand-in recogniser in tests) and Hindi transliteration for search.
- Official YouTube embed playback, the strict authorised-source matcher, and *Playback unavailable* instead of substitution.

## Blocked or waiting

| Item | Waiting for |
| --- | --- |
| Accounts, family and admin on the live site | MongoDB Atlas cluster; `MONGODB_URI`, `JWT_ACCESS_SECRET`, `PUBLIC_APP_URL`, `ADMIN_EMAILS`, `CRON_SECRET` in Vercel |
| Any song outside the catalogue (new releases, Punjabi, old songs) and the last 19 catalogue songs | `YOUTUBE_API_KEY` (Google Cloud). The search UI is built and tested with recorded results |
| Jamendo licensed audio | `JAMENDO_CLIENT_ID`, and a network that can reach api.jamendo.com |
| Password-reset email delivery | `RESEND_API_KEY` and `EMAIL_FROM` on a verified domain |
| OpenAI interpretation | `OPENAI_API_KEY` (paid) |
| Personal uploads (Provider C), moderation, complaints queue | Object storage with signed URLs, malware scanning, a copyright and takedown process: product, legal and paid-service decisions |
| Google sign-in, MFA for admins | OAuth client credentials; a product decision on MFA method |

## Deviations from the master prompt

- **No Axios, Swiper or React Hook Form.** The app uses a small `fetch` wrapper, native CSS scroll-snap carousels and plain controlled forms. Zod is used on the server for every input. This follows the prompt's "do not introduce unnecessary libraries".
- **Feature flags are per browser**, not stored on the server. They are an operator preview tool and are labelled as such.
- **Rate limits are per function instance** on Vercel (in memory). A shared store such as Redis would be needed for strict global limits.
