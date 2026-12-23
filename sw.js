// Al cambiar un .js, subir su ?v= en index.html y acá, para no mezclar versiones.
// Con señal usa siempre la última versión publicada; sin señal, la copia guardada.
const PREFIJO = 'calculadora-viajes-';
const CACHE = PREFIJO + 'v4';
const ARCHIVOS = ['./', 'index.html', 'calculo.js?v=4', 'ruta.js?v=4', 'app.js?v=4', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fuente.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // El dominio github.io se comparte con otras páginas de la cuenta: solo se borran las copias propias.
  const viejas = (await caches.keys()).filter((k) => k.startsWith(PREFIJO) && k !== CACHE);
  await Promise.all(viejas.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Las versiones 1 a 3 podían quedar con archivos viejos: se recargan una sola vez.
  if (viejas.some((k) => /v[1-3]$/.test(k))) {
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  }
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const copia = await (await caches.open(CACHE)).match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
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
