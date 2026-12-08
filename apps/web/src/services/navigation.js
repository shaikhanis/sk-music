/**
 * Lets code outside React components (SK's voice commands) change the page. The app shell
 * registers the router's navigate function; elsewhere (tests, before mount) it is a no-op and
 * the assistant's reply still carries a link to the page.
 */
let navigator = null;

export function setNavigator(fn) {
  navigator = typeof fn === 'function' ? fn : null;
  return () => {
    if (navigator === fn) navigator = null;
  };
}

/** Same-site paths only ("/settings"), never a full URL. */
export function navigateTo(path) {
  if (!navigator || typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return false;
  navigator(path);
  return true;
}
