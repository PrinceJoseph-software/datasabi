/* DataSabi service worker: works offline, stays fresh online. */
const VERSION = 'datasabi-v7';
const SHELL = [
  './', 'index.html', 'privacy.html', 'manifest.webmanifest',
  'src/styles.css', 'src/app.js', 'src/calc.js', 'src/format.js', 'src/state.js', 'src/export.js', 'src/plans.js', 'src/tour.js', 'src/analytics.js', 'src/page.js',
  'assets/logo.svg', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/fonts/plus-jakarta-sans-latin.woff2', 'assets/fonts/plus-jakarta-sans-latin-ext.woff2',
  'assets/networks/mtn.webp', 'assets/networks/airtel.webp', 'assets/networks/glo.webp', 'assets/networks/t2.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** Network first (so a new deploy shows at once), falling back to the cache when offline or slow. */
async function fresh(request) {
  const cache = await caches.open(VERSION);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  network.catch(() => {}); // handled below; avoid an unhandled rejection when the cache wins
  const slow = new Promise((resolve) => setTimeout(resolve, 3000));
  try {
    const winner = await Promise.race([network, slow.then(() => cache.match(request, { ignoreSearch: true }))]);
    if (winner) return winner;
    return await network;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return cache.match('index.html');
    throw new Error('offline');
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/_vercel/')) return;
  event.respondWith(fresh(request));
});
