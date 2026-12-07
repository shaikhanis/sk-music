import { useCallback, useEffect, useRef, useState } from 'react';

/** The browser's Web Speech API recogniser, if any (Chrome, Edge and Safari have one; Firefox does not). */
export const getRecognitionClass = () => (typeof window === 'undefined' ? null : (window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null));

const ERRORS = {
  'not-allowed': 'Microphone access is blocked. Allow the microphone for this site in your browser’s address bar, then try again.',
  'service-not-allowed': 'Speech recognition is turned off in this browser.',
  'audio-capture': 'No microphone was found. Check that one is connected.',
  'no-speech': 'I didn’t hear anything. Tap the mic and try again.',
  network: 'The browser’s speech service could not be reached. Check your connection or type instead.',
  'language-not-supported': 'This browser cannot recognise the selected language. Try English or type instead.',
  aborted: null,
};

/**
 * Tap-to-talk speech recognition.
 * status: idle | listening | error | unsupported. `interim` is the live transcript.
 * `onFinal(text)` receives the recognised sentence. Audio never reaches SK: the browser's own
 * speech service turns it into text.
 */
export function useSpeechRecognition({ lang = 'en-IN', onFinal }) {
  const Recognition = getRecognitionClass();
  const [status, setStatus] = useState(Recognition ? 'idle' : 'unsupported');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  }, [onFinal]);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!Recognition) return;
    recRef.current?.abort();
    const rec = new Recognition();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let delivered = false;
    rec.onstart = () => {
      setStatus('listening');
      setError('');
      setInterim('');
    };
    rec.onresult = (event) => {
      let text = '';
      let final = false;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        text += event.results[i][0].transcript;
        if (event.results[i].isFinal) final = true;
      }
      setInterim(text);
      if (final && !delivered && text.trim()) {
        delivered = true;
        finalRef.current?.(text.trim().slice(0, 300));
      }
    };
    rec.onerror = (event) => {
      const message = ERRORS[event.error];
      if (message === null) return;
      setError(message ?? 'Voice input stopped unexpectedly. Try again or type instead.');
      setStatus('error');
    };
    rec.onend = () => {
      recRef.current = null;
      setStatus((s) => (s === 'error' ? s : 'idle'));
      setInterim((t) => (delivered ? t : ''));
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setError('Voice input could not start. Try again.');
      setStatus('error');
    }
  }, [Recognition, lang]);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported: Boolean(Recognition), status, interim, error, start, stop };
}
