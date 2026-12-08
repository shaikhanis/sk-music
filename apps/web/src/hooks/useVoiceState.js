import { useEffect, useState, useSyncExternalStore } from 'react';
import { handsFree } from '../services/voice/handsFree.js';
import { isSpeaking, onSpeakingChange } from '../services/voice/speech.js';

/** Live hands-free state ({ state, error }). */
export function useHandsFreeState() {
  const [value, setValue] = useState(handsFree.getState());
  useEffect(() => handsFree.subscribe(setValue), []);
  return value;
}

/** True while SK is reading a reply aloud. */
export function useSpeaking() {
  return useSyncExternalStore(onSpeakingChange, isSpeaking, () => false);
}
