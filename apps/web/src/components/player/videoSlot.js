/**
 * Where the official YouTube player should sit. The iframe itself never moves in the DOM
 * (moving an iframe reloads it); the stage repositions over a registered slot instead,
 * e.g. the artwork area of the full-screen player.
 */
let slot = null;
const listeners = new Set();

/** Callback ref for the slot element. */
export function setVideoSlot(el) {
  if (slot === el) return;
  slot = el;
  listeners.forEach((fn) => fn());
}

export const videoSlot = {
  get: () => slot,
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
