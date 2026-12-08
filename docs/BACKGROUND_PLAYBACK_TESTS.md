# Background playback: what is built and how to test it on a phone

**Status: IMPLEMENTED BUT NOT REAL-DEVICE VERIFIED.**

No phone was available during development, and JioSphere does not run on a desktop. Every "Result" cell for a phone below is therefore **Not tested yet**. The results come from you running the checklist at the end of this page. Nothing here claims a phone result that was not observed on a phone.

## Which songs can play in the background

| Source | Shown in SK as | Background, screen off, lock screen |
| --- | --- | --- |
| Free release (Internet Archive, Creative Commons) | *Free release*, with licence | **Designed to work.** A plain audio file in SK's own audio element. |
| Apple preview | *Preview · 30 s* | **Designed to work**, for 30 seconds per song. |
| Official YouTube upload | *YouTube* with the visible player | **No.** YouTube's terms forbid background play of embedded videos, and phone browsers pause them. SK resumes the song when you come back. |
| Metadata only (no authorised source) | *Playback unavailable* | Nothing plays. |

To get music with the screen off, either play from **Free Music**, or turn on **Settings › Audio › Prefer audio that keeps playing with the screen off**. With that setting on, SK picks the Apple preview where one exists.

## What the code does

| Piece | Where | What it does |
| --- | --- | --- |
| One audio element | `apps/web/src/services/playback/audioAdapter.js` | One `Audio()` for all direct audio. Never more than one player, never overlapping sound. No Web Audio graph, so the browser treats it as ordinary media playback. |
| Media Session | `services/playback/mediaSession.js`, bound in `playbackService.js` | Title, artist, album and artwork on the lock screen and notification. Handles play, pause, next, previous, seek to, seek ±10 s, and stop. Updates position and duration so the lock-screen progress bar is right. |
| Pauses from outside | `services/playback/controller.js` (`'paused'` event) | When the system pauses the audio (a call, another app taking audio, headphones unplugged), SK shows Paused instead of pretending to play. |
| Coming back | `controller.js` (`onVisibility`, `resumeAfterBackground`) | If the browser paused a song **while SK was hidden** and you did not pause it yourself, SK carries on when you return. A pause you made (in SK or on the lock screen) stays paused. |
| Next song with the screen off | `controller.js`, queue autoplay | When an audio song ends, the next audio song starts from the same element. Phones normally allow this because audio is already playing. |
| Installable app (PWA) | `public/manifest.webmanifest`, `public/sw.js` | Install to the home screen. It opens in its own window and has the same playback rules as the browser. The service worker never stores music. |

## Automated tests (desktop Chromium, simulated)

These run in desktop Chrome under Playwright, or in jsdom. They check SK's logic, **not** what a phone's operating system does.

| What | Test | Result |
| --- | --- | --- |
| Media Session metadata, actions and position | `src/services/playback/mediaSession.test.js` (unit, mocked `navigator.mediaSession`) | Pass |
| A song the browser paused while hidden carries on when you come back | `src/services/playback/controller.test.js` (unit, simulated `visibilitychange`) | Pass |
| A free release plays its own audio file through SK's player | `e2e/free-music.spec.js` (Chromium; archive.org answers and audio are **mocked**) | Pass |
| An Apple preview plays and is labelled as a preview | `e2e/discovery.spec.js` (Chromium; audio **mocked**) | Pass |
| Only one player at a time; switching songs stops the previous one | `e2e/playback.spec.js` (live YouTube) | Pass |
| The app shell opens offline and says music needs a connection | `e2e/pwa.spec.js` (Chromium's simulated offline mode) | Pass |

## The ten scenarios, per browser

Expected behaviour is for a **free release or Apple preview**. A YouTube song pauses in the background on every phone browser, by design.

| # | Scenario | Expected | JioSphere (Android) | Chrome (Android) | Safari (iPhone) | Desktop Chrome |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Open SK, play a free release | Plays, and lock-screen and notification controls appear | Not tested yet | Not tested yet | Not tested yet | Pass (automated, mocked audio) |
| 2 | Switch to another app | Keeps playing | Not tested yet | Not tested yet | Not tested yet | n/a |
| 3 | Minimise the browser (home button) | Keeps playing | Not tested yet | Not tested yet | Not tested yet | n/a |
| 4 | Lock the phone | Keeps playing | Not tested yet | Not tested yet | Not tested yet | n/a |
| 5 | Screen times out by itself | Keeps playing | Not tested yet | Not tested yet | Not tested yet | n/a |
| 6 | Pause and play from the lock screen | Works; SK shows the same state when you return | Not tested yet | Not tested yet | Not tested yet | n/a |
| 7 | Next and previous from the lock screen | Changes song; the lock screen shows the new title | Not tested yet | Not tested yet | Not tested yet | n/a |
| 8 | Song ends with the screen off | The next song in the queue starts | Not tested yet | Not tested yet | Not tested yet | n/a |
| 9 | Bluetooth headphones: play/pause buttons, then disconnect | Buttons work; disconnecting pauses (Android's standard behaviour) | Not tested yet | Not tested yet | Not tested yet | n/a |
| 10 | Incoming phone call during playback | Pauses for the call; on return to SK it carries on, or one tap on Play resumes | Not tested yet | Not tested yet | Not tested yet | n/a |

### What to expect from JioSphere

JioSphere is built on Chromium, so it should behave like Chrome on Android: media in a background tab keeps playing, and the Media Session API drives the notification controls. That is an expectation, not a result. Some Chromium-based browsers drop the media notification or stop background tabs to save battery. If JioSphere does that, the free fix is to **install SK from Chrome** (*Add to Home screen*) and play from the installed app. If JioSphere stops audio even then, only a native app can do better, and that is out of scope for this phase.

### Battery settings that can stop music

Android battery savers (on Xiaomi, Oppo, Vivo, Realme, Samsung and others) may stop a browser in the background. If playback stops after a few minutes with the screen off: open **Settings › Apps › JioSphere (or Chrome) › Battery** and choose **Unrestricted** or **No restrictions**. This is a phone setting that SK cannot change.

## Checklist for testing on your phone

Before you start: use mobile data or home Wi-Fi (not a corporate network), set the volume to a medium level, and keep earphones ready for scenario 9.

1. Open **https://sk-music-plum.vercel.app** (or the preview link) in **JioSphere**.
2. Tap **Free Music** in the menu. Open any release, and tap **Play**.
3. Pull down the notification shade: you should see SK's title, artist, cover art and controls. *(Scenario 1)*
4. Open WhatsApp for 30 seconds, then come back. *(2)*
5. Press the home button for 30 seconds. *(3)*
6. Lock the phone with the power button and wait one minute. *(4)*
7. Put the phone down and let the screen turn itself off. *(5)*
8. On the lock screen, press Pause, then Play. Unlock and check that SK shows the same state. *(6)*
9. On the lock screen, press Next, then Previous. *(7)*
10. Seek near the end of a song, lock the phone, and wait for the next song to start. *(8)*
11. Connect Bluetooth earphones, use their play/pause button, then switch them off. *(9)*
12. Ask someone to call you while a song plays. After the call, return to SK. *(10)*
13. Repeat steps 1 to 12 in **Chrome**. Then install SK (Chrome menu › **Add to Home screen**), open it from the home screen, and repeat once more.
14. Bonus: repeat step 2 with a Bollywood song from the Home page. It should pause when you lock the phone (YouTube rules) and carry on when you return.

For each step, note: **Pass**, **Fail** (what happened), and the phone model and Android version. Send the notes, and the results go into the table above.
