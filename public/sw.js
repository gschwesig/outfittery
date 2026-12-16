// Offline cache. App shell: network first. Static assets: cache first.
// The background-removal model gets its own cache so it survives app updates.
const CACHE = 'outfittery-v2';
const MODEL_CACHE = 'outfittery-model';
const MODEL_HOST = 'staticimgly.com';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches.keys()
      // Only our own old caches: the recognition model sits in caches of its library (transformers-…) and must stay.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('outfittery') && k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

const opts = { ignoreVary: true };

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isModel = url.hostname.endsWith(MODEL_HOST);
  if (url.origin !== self.location.origin && !isModel) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(new URL('./', self.location.href).href, copy));
          return res;
        })
        .catch(() => caches.match(new URL('./', self.location.href).href, opts).then((r) => r || Response.error())),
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
