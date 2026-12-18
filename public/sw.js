// Offline cache. Pages (start page and app): network first. Static assets: cache first.
// The background-removal model gets its own cache so it survives app updates.
// v2: the app moved from / to /app/; v1 kept the app page under /.
const CACHE = 'schraenk-v2';
const MODEL_CACHE = 'schraenk-model';
const MODEL_HOST = 'staticimgly.com';
const PAGES = ['./', './app/'].map((p) => new URL(p, self.location.href).href);

// Keep both pages ready, so old home-screen icons (they open /) and new ones (/app/) both start offline.
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PAGES)).catch(() => undefined).then(() => self.skipWaiting())),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches.keys()
      // Only our own old caches: the recognition model sits in caches of its library (transformers-…) and must stay.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('schraenk') && k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

/** Cache key of a page: its path without query, hash or index.html. */
const pageKey = (url) => {
  const u = new URL(url);
  return u.origin + u.pathname.replace(/index\.html$/, '');
};

const opts = { ignoreVary: true };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isModel = url.hostname.endsWith(MODEL_HOST);
  if (url.origin !== self.location.origin && !isModel) return;
  // Videos are fetched in byte ranges, which a cached whole response would break (Safari won't play them).
  if (url.pathname.endsWith('.mp4')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(pageKey(req.url), copy));
          }
          return res;
        })
        .catch(() => {
          const key = pageKey(req.url);
          const fallback = key.startsWith(PAGES[1]) ? PAGES[1] : PAGES[0];
          return caches.match(key, opts).then((r) => r || caches.match(fallback, opts)).then((r) => r || Response.error());
        }),
    );
    return;
  }

  const name = isModel ? MODEL_CACHE : CACHE;
  e.respondWith(
    caches.match(req, opts).then((hit) =>
      hit ||
      fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(name).then((c) => c.put(req, copy));
        }
        return res;
      }),
    ),
  );
});
