/* Offline service worker (generated into dist/sw.js by tools/vite-sw.mjs; never used by `vite dev`). */
const VERSION = "62054b346392";
const PRECACHE = ["./","apple-touch-icon.png","assets/browser-B8YdzZB7.js","assets/es-CM5PaXNG.js","assets/export-hEZV4TVS.js","assets/index-B20CVEux.js","assets/index-C4XnQgBI.css","assets/pdf-BtDmaPWW.js","assets/pdf.worker.min-B5Yc7dP4.mjs","assets/pdf.worker.min-KjUCs6t_.js","assets/text-VlE8WOLj.js","favicon-32.png","icon-192.png","icon-512.png","icon-maskable-512.png","manifest.webmanifest","index.html"];
const CACHE = 'notes-' + VERSION;
const scope = self.registration.scope; // ends with '/'; every URL below is relative to it
const abs = (u) => new URL(u, scope).href;
const PRECACHED = new Set(PRECACHE.map(abs));

// Install fills a fresh cache. No skipWaiting: a new version takes over on the next launch,
// after every open tab of the old one has closed (never mid-session).
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(abs(u), { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith('notes-') && k !== CACHE).map((k) => caches.delete(k)))));
});

async function cacheFirst(req, key, store) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (store && res.ok) cache.put(key, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.hash = '';
  url.search = '';
  if (!url.href.startsWith(scope)) return; // other origins / paths: network as usual
  if (req.mode === 'navigate') { e.respondWith(cacheFirst(req, abs('./'), false)); return; }
  if (PRECACHED.has(url.href)) { e.respondWith(cacheFirst(req, url.href, false)); return; }
  // pdf.js data (CMaps, fonts, wasm): cached on first use.
  if (url.href.startsWith(abs('pdfjs/'))) { e.respondWith(cacheFirst(req, url.href, true)); return; }
});
