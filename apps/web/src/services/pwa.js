/**
 * Progressive web app support: the service worker (app shell offline, installable), the
 * browser's install prompt, and whether the device is online.
 *
 * The worker caches SK's own files only. It never stores music, artwork or API answers.
 */

const listeners = new Set();
let deferredPrompt = null;
let installed = false;

const notify = () => listeners.forEach((fn) => fn());

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

/** iPhone and iPad browsers have no install prompt: the listener uses Share › Add to Home Screen. */
export function isIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** 'installed' | 'available' | 'ios' | 'unsupported' */
export function installState() {
  if (installed || isStandalone()) return 'installed';
  if (deferredPrompt) return 'available';
  if (isIos()) return 'ios';
  return 'unsupported';
}

export function subscribeInstall(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Shows the browser's own install dialog. Resolves to 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  const prompt = deferredPrompt;
  if (!prompt) return 'unavailable';
  deferredPrompt = null;
  notify();
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  return outcome;
}

/** Sends the built files this page already loaded to the worker, so the shell works offline. */
function shareLoadedAssets(registration) {
  const worker = registration.active ?? registration.waiting ?? registration.installing;
  if (!worker || typeof performance === 'undefined') return;
  const urls = performance
    .getEntriesByType('resource')
    .map((e) => e.name)
    .filter((u) => {
      try {
        const url = new URL(u);
        return url.origin === window.location.origin && url.pathname.startsWith('/assets/');
      } catch {
        return false;
      }
    });
  if (urls.length) worker.postMessage({ type: 'cache-assets', urls });
}

export function initPwa({ register = import.meta.env.PROD } = {}) {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the browser's prompt for SK's own "Install" button instead of a surprise banner.
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });
  if (!register || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(shareLoadedAssets)
      .catch(() => {
        // Without the worker SK still works online; it just cannot be opened offline.
      });
  });
}
