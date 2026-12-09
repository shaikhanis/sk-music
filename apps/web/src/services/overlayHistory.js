/**
 * Makes the phone's Back button close sheets and dialogs before it leaves the page.
 *
 * While at least one overlay is open, ONE extra history entry exists (same URL, the router's own
 * state kept, so React Router sees the same location). Back pops it: the topmost overlay closes,
 * and if others are still open a new entry is pushed for them. Closing overlays from the UI removes
 * the entry again. The check is deferred a tick, so closing one sheet and opening another in the
 * same click (Now Playing → Queue) keeps a single entry instead of fighting over it.
 */
const stack = []; // { id, close }
let entryPushed = false;
let ignorePops = 0;
let listening = false;
let pending = null;

const hasHistory = () => typeof window !== 'undefined' && typeof window.history?.pushState === 'function';

function pushEntry() {
  if (entryPushed || !hasHistory()) return;
  window.history.pushState({ ...(window.history.state ?? {}), skOverlay: true }, '');
  entryPushed = true;
}

function onPopState() {
  if (ignorePops > 0) {
    ignorePops -= 1;
    return;
  }
  entryPushed = false;
  const top = stack.at(-1);
  if (!top) return;
  top.close();
  // Other overlays are still open below it: keep one entry for them.
  if (stack.length > 1) queueMicrotask(pushEntry);
}

function settle() {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    if (stack.length) {
      pushEntry();
    } else if (entryPushed) {
      entryPushed = false;
      // Only step back over OUR entry (a link may have navigated on top of it meanwhile).
      if (window.history.state?.skOverlay) {
        ignorePops += 1;
        window.history.back();
      }
    }
  }, 0);
}

/** Registers an open overlay; returns the function to call when it closes. */
export function registerOverlay(close) {
  if (!hasHistory()) return () => {};
  if (!listening) {
    window.addEventListener('popstate', onPopState);
    listening = true;
  }
  const entry = { id: Symbol('overlay'), close };
  stack.push(entry);
  settle();
  return () => {
    const i = stack.indexOf(entry);
    if (i >= 0) stack.splice(i, 1);
    settle();
  };
}

/** Test helper: forget all state. */
export function resetOverlayHistory() {
  stack.length = 0;
  entryPushed = false;
  ignorePops = 0;
  clearTimeout(pending);
  pending = null;
}

let locks = 0;
let savedOverflow = '';
/** Locks page scrolling while any overlay is open (counted, so nested overlays restore correctly). */
export function lockScroll() {
  if (typeof document === 'undefined') return () => {};
  if (locks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  locks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0) document.body.style.overflow = savedOverflow;
  };
}
