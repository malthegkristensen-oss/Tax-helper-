// Gemmer appens filer, så den også åbner uden internet. Hæv tallet, når filerne ændres.
const CACHE = 'modelskat-5';
const FILES = ['./', 'index.html', 'css/app.css', 'js/tax.js', 'js/platform.js', 'js/app.js', 'manifest.webmanifest', 'fonts/nunito.woff2', 'fonts/anton.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'lib/pdf.min.mjs', 'lib/pdf.worker.min.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('modelskat-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
