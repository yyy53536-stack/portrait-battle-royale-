/* Whole game is one HTML file. Online: always fetch the newest page. Offline: play from the cache. */
const CACHE = 'zawbaa-v4';
const CORE = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((n) => n.startsWith('zawbaa-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const page = request.mode === 'navigate';
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(page ? './' : request, { ignoreSearch: true });
      if (hit && !page) return hit;
      try {
        // A slow connection should not hold the game back when a copy is already here
        const res = await (hit ? Promise.race([fetch(request), new Promise((_, no) => setTimeout(no, 4000))]) : fetch(request));
        if (res.ok) await cache.put(page ? './' : request, res.clone());
        return res.ok || !hit ? res : hit;
      } catch (err) {
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});
