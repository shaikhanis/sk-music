import { useSyncExternalStore } from 'react';
import { installState, subscribeInstall } from '../services/pwa.js';

function subscribeOnline(fn) {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
}

/** True while the browser reports a network connection. */
export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine !== false,
    () => true,
  );
}

/** 'installed' | 'available' | 'ios' | 'unsupported' */
export function useInstallState() {
  return useSyncExternalStore(subscribeInstall, installState, () => 'unsupported');
}
