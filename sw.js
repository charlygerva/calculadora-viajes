// Con señal usa siempre la última versión publicada; sin señal, la copia guardada.
const PREFIJO = 'calculadora-viajes-';
const CACHE = PREFIJO + 'v3';
const ARCHIVOS = ['./', 'index.html', 'calculo.js', 'ruta.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fuente.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // El dominio github.io se comparte con otras páginas de la cuenta: solo se borran las copias propias.
  const viejas = (await caches.keys()).filter((k) => k.startsWith(PREFIJO) && k !== CACHE);
  await Promise.all(viejas.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Las versiones 1 y 2 seguían mostrando el diseño viejo: se recargan una sola vez.
  if (viejas.some((k) => /v[12]$/.test(k))) {
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  }
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const copia = await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true });
    const red = fetch(e.request.url, { cache: 'no-cache' }).then(async (r) => {
      if (r.ok) await (await caches.open(CACHE)).put(e.request.url, r.clone());
      return r;
    });
    if (!copia) return red;
    e.waitUntil(red.catch(() => {}));
    const espera = new Promise((ok) => setTimeout(ok, 2500, copia)); // con mala señal no se queda esperando
    return Promise.race([red.then((r) => (r.ok ? r : copia), () => copia), espera]);
  })());
});
