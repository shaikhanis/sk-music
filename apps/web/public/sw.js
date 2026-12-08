/*
 * SK Music service worker: makes the app installable and lets its shell open offline.
 *
 * What it caches (same origin only):
 *   - the app shell: the page itself (network first, so a new release is picked up at once);
 *   - SK's own built code under /assets/ (listed in /precache.json at build time; file names
 *     change with every build, so a cached copy is always the right one), plus icons and the
 *     manifest.
 * What it never touches:
 *   - /api/ (live data, accounts), and every other website: music, previews, artwork, YouTube.
 *     No audio is ever stored, and nothing here pretends a song can play offline.
 */
// Replaced at build time with an id of the build (see vite/pwaPlugin.js).
const VERSION = 'sk-shell-dev';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];
const MAX_ASSETS = 160;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(async (cache) => {
        await cache.addAll(SHELL);
        // Every page's code, so any page opens offline after one visit. Best effort: a failure
        // here leaves SK working online, as before.
        try {
          const res = await fetch('/precache.json', { cache: 'no-store' });
          if (res.ok) {
            const { files } = await res.json();
            await cache.addAll(files.filter((f) => typeof f === 'string' && f.startsWith('/assets/')));
          }
        } catch {
          // ignore
        }
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Keeps the cache small: oldest built files go first. */
async function trim(cache) {
  const keys = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith('/assets/'));
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(old);
}

async function cacheAsset(request) {
  const cache = await caches.open(VERSION);
  // Built files are named by content, so the Origin header (Vary: Origin) never changes the answer.
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

async function page(request) {
  const cache = await caches.open(VERSION);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put('/', response.clone());
    return response;
  } catch {
    // Offline: the shell opens, and the app itself says that music needs a connection.
    return (await cache.match('/', { ignoreVary: true })) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(page(request));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg' || url.pathname === '/manifest.webmanifest') {
    event.respondWith(cacheAsset(request));
  }
});

// The page sends the built files it loaded before this worker took control, so the first
// visit is enough for the shell to open offline next time.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (data?.type !== 'cache-assets' || !Array.isArray(data.urls)) return;
  const urls = data.urls
    .filter((u) => typeof u === 'string')
    .map((u) => new URL(u, self.location.origin))
    .filter((u) => u.origin === self.location.origin && u.pathname.startsWith('/assets/'))
    .slice(0, MAX_ASSETS);
  event.waitUntil(Promise.all(urls.map((u) => cacheAsset(new Request(u.pathname)).catch(() => null))));
});
