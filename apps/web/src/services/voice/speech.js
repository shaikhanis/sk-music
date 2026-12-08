/**
 * SK's spoken replies, through the browser's own speech synthesis (no audio leaves the device in
 * most browsers; Chrome's "Google" voices are synthesised by Google).
 *
 * One utterance at a time: a new reply cancels the previous one, and stopSpeaking() interrupts.
 * Listeners (the assistant UI, the hands-free listener) are told when SK starts and stops speaking,
 * so the microphone can pause while SK talks and never hears SK itself.
 */
const listeners = new Set();
let speaking = false;

export const speechOutputSupported = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

const setSpeaking = (value) => {
  if (speaking === value) return;
  speaking = value;
  listeners.forEach((fn) => fn(value));
};

export function onSpeakingChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const isSpeaking = () => speaking;

/** Prefers a natural voice for the language (en-IN, hi-IN), then any voice of that language. */
export function pickVoice(voices, lang) {
  const base = lang.split('-')[0];
  const score = (v) =>
    (v.lang === lang ? 4 : v.lang?.startsWith(base) ? 2 : 0) + (/natural|neural|google|enhanced|premium/i.test(v.name) ? 1 : 0);
  return [...voices].filter((v) => v.lang?.startsWith(base)).sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Text to read aloud: no quotes, no symbols, no list markers. */
export function speakable(text) {
  return String(text ?? '')
    .replace(/[“”"«»]/g, '')
    .replace(/\s*[·•|→]\s*/g, ', ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 400);
}

export function speak(text, { lang = 'en-IN' } = {}) {
  if (!speechOutputSupported()) return false;
  const synth = window.speechSynthesis;
  const words = speakable(text);
  if (!words) return false;
  synth.cancel();
  const utterance = new window.SpeechSynthesisUtterance(words);
  // Replies in Devanagari are read by a Hindi voice; English and Hinglish by an Indian English one.
  const voiceLang = /[ऀ-ॿ]/u.test(words) ? 'hi-IN' : lang.startsWith('hi') ? 'en-IN' : lang;
  utterance.lang = voiceLang;
  const voice = pickVoice(synth.getVoices?.() ?? [], voiceLang);
  if (voice) utterance.voice = voice;
  utterance.rate = 1.02;
  utterance.onstart = () => setSpeaking(true);
  utterance.onend = () => setSpeaking(false);
  utterance.onerror = () => setSpeaking(false);
  setSpeaking(true);
  synth.speak(utterance);
  return true;
}

export function stopSpeaking() {
  if (speechOutputSupported()) window.speechSynthesis.cancel();
  setSpeaking(false);
}
