import { normalize } from '@sk/shared';

/**
 * "SK" wake-phrase detection on TEXT that a speech recogniser has already produced.
 *
 * This is not an always-on, on-device wake-word engine: in the browser it only runs while the
 * listener has turned on hands-free mode and the SK tab is open and visible (the browser's speech
 * service transcribes what the microphone hears). See docs/VOICE_AND_WAKE_WORD.md.
 *
 * Speech services write "SK" in several ways: "SK", "S K", "S.K.", "esk", "ess kay", "एसके".
 * The phrase must open the sentence, so "ask me" or "risk" never trigger it.
 */
const GREETING = '(?:hey|hi|ok|okay|hello|he|hay|हे|हाय|ओके|हेलो)';
const NAME = '(?:sk|s k|ess kay|es kay|eskay|esk|eskey|एसके|एस के)';
const WAKE_AT_START = new RegExp(`^(?:${GREETING}\\s+)?${NAME}(?=\\s|$)\\s*`, 'u');

/** @returns {{matched: boolean, remainder: string}} the words after the wake phrase, normalised */
export function detectWakePhrase(transcript) {
  const text = normalize(transcript);
  const m = text.match(WAKE_AT_START);
  return m ? { matched: true, remainder: text.slice(m[0].length).trim() } : { matched: false, remainder: text };
}

/** Removes a leading wake phrase from already-normalised text. */
export const stripWakePhrase = (normalizedText) => normalizedText.replace(WAKE_AT_START, '');
