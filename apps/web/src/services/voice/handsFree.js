import { detectWakePhrase } from '@sk/music-engine/assistant/wakeWord';

/**
 * Hands-free "Hey SK" for the web app.
 *
 * What it is: continuous speech recognition (the browser's Web Speech API) that runs ONLY while
 * the listener has turned hands-free on, has agreed to the voice notice, and the SK tab is open and
 * visible. Each sentence is checked for the wake phrase ("SK", "Hey SK"). What follows the phrase,
 * or the next sentence, is handled as a command.
 *
 * What it is not: an always-on, on-device wake-word engine. Browsers stop the microphone when the
 * tab is hidden or the screen is locked, and Chrome sends what it hears to Google's speech service.
 * The app shows a visible indicator whenever this is listening. See docs/VOICE_AND_WAKE_WORD.md.
 */
const AWAKE_MS = 8000;
const ERROR_TEXT = {
  'not-allowed': 'Microphone access is blocked, so hands-free is off. Allow the microphone for this site to use it.',
  'service-not-allowed': 'This browser does not allow continuous speech recognition, so hands-free is off.',
  'audio-capture': 'No microphone was found, so hands-free is off.',
  'language-not-supported': 'This browser cannot recognise the selected language for hands-free.',
};

export function createHandsFree({ getRecognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null), doc = typeof document === 'undefined' ? null : document, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
  let enabled = false;
  let suspended = false; // while SK is speaking
  let rec = null;
  let state = 'off'; // off · listening · awake · paused · error · unsupported
  let error = '';
  let lang = 'en-IN';
  let awakeTimer = null;
  let restartTimer = null;
  let quickEnds = 0;
  let startedAt = 0;
  const handlers = { onWake: () => {}, onCommand: () => {} };
  const subscribers = new Set();

  const notify = () => subscribers.forEach((fn) => fn({ state, error }));
  const setState = (next, message = '') => {
    state = next;
    error = message;
    notify();
  };

  function goAwake() {
    clearTimeoutFn(awakeTimer);
    setState('awake');
    awakeTimer = setTimeoutFn(() => {
      if (state === 'awake') setState('listening');
    }, AWAKE_MS);
  }

  function handleSentence(text) {
    const clean = String(text ?? '').trim();
    if (!clean) return;
    if (state === 'awake') {
      clearTimeoutFn(awakeTimer);
      setState('listening');
      handlers.onCommand(clean.slice(0, 300));
      return;
    }
    const { matched, remainder } = detectWakePhrase(clean);
    if (!matched) return; // ordinary conversation in the room is ignored
    if (remainder) handlers.onCommand(remainder.slice(0, 300));
    else {
      goAwake();
      handlers.onWake();
    }
  }

  const shouldRun = () => enabled && !suspended && doc?.visibilityState !== 'hidden';

  function scheduleRestart(ms) {
    clearTimeoutFn(restartTimer);
    restartTimer = setTimeoutFn(() => {
      if (shouldRun() && !rec) begin();
    }, ms);
  }

  function begin() {
    const Recognition = getRecognition();
    if (!Recognition) {
      enabled = false;
      setState('unsupported', 'Hands-free needs speech recognition, which this browser does not have. Try Chrome or Edge.');
      return;
    }
    const r = new Recognition();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) handleSentence(event.results[i][0].transcript);
      }
    };
    r.onerror = (event) => {
      const message = ERROR_TEXT[event.error];
      if (message) {
        enabled = false;
        setState('error', message);
      }
    };
    r.onend = () => {
      rec = null;
      if (!shouldRun()) return;
      // Browsers end recognition after silence or a network blip: start again, backing off if it
      // keeps ending at once (e.g. offline) so it never spins.
      quickEnds = Date.now() - startedAt < 1500 ? quickEnds + 1 : 0;
      scheduleRestart(quickEnds > 3 ? 5000 : 300);
    };
    rec = r;
    startedAt = Date.now();
    try {
      r.start();
      if (state !== 'awake') setState('listening');
    } catch {
      rec = null;
      scheduleRestart(1000);
    }
  }

  function halt(nextState) {
    clearTimeoutFn(restartTimer);
    clearTimeoutFn(awakeTimer);
    const r = rec;
    rec = null;
    if (r) {
      r.onend = null;
      r.onresult = null;
      r.onerror = null;
      try {
        r.abort();
      } catch {
        // already stopped
      }
    }
    if (nextState) setState(nextState);
  }

  function onVisibility() {
    if (!enabled) return;
    if (doc.visibilityState === 'hidden') halt('paused');
    else if (!suspended) begin();
  }

  return {
    configure({ onWake, onCommand, language }) {
      if (onWake) handlers.onWake = onWake;
      if (onCommand) handlers.onCommand = onCommand;
      if (language && language !== lang) {
        lang = language;
        if (rec) {
          halt();
          if (shouldRun()) begin();
        }
      }
    },
    start() {
      if (enabled) return;
      enabled = true;
      doc?.addEventListener('visibilitychange', onVisibility);
      if (shouldRun()) begin();
      else setState('paused');
    },
    stop() {
      enabled = false;
      doc?.removeEventListener('visibilitychange', onVisibility);
      halt('off');
    },
    /** Pause while SK speaks, so it never hears itself. */
    suspend() {
      if (!enabled || suspended) return;
      suspended = true;
      const wasAwake = state === 'awake';
      halt();
      if (wasAwake) state = 'awake';
    },
    resume() {
      if (!suspended) return;
      suspended = false;
      if (shouldRun()) begin();
    },
    /** Treat the next sentence as a command (after SK asked a question). */
    expectReply: () => {
      if (enabled) goAwake();
    },
    subscribe(fn) {
      subscribers.add(fn);
      fn({ state, error });
      return () => subscribers.delete(fn);
    },
    getState: () => ({ state, error }),
    _handleSentence: handleSentence, // for tests
  };
}

export const handsFree = createHandsFree();
