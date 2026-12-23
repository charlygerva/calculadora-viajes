// Al cambiar la app, subir el número de versión para que los dispositivos la actualicen.
const PREFIJO = 'calculadora-viajes-';
const CACHE = PREFIJO + 'v2';
const ARCHIVOS = ['./', 'index.html', 'calculo.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fuente.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // El dominio github.io se comparte con otras páginas de la cuenta: solo se borran las copias propias.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIJO) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
