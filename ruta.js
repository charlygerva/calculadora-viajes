'use strict';
// Localidades: Georef (datos.gob.ar). Distancias: OSRM de FOSSGIS con datos de OpenStreetMap.
// Condiciones de FOSSGIS: citar la fuente y no más de un pedido por segundo; acá se pide solo al elegir localidades.
const Ruta = (() => {
  const GEOREF = 'https://apis.datos.gob.ar/georef/api/';
  const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  async function pedir(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  // Ningún listado oficial está completo: a uno le falta Campana y otro ordena primero los parajes.
  async function buscar(texto) {
    const buscado = simple(texto);
    const consulta = '?max=40&campos=nombre,provincia.nombre,departamento.nombre,centroide,categoria&nombre=' + encodeURIComponent(texto.trim());
    const partes = await Promise.allSettled(['localidades', 'asentamientos'].map((r) => pedir(GEOREF + r + consulta).then((j) => j[r])));
    if (partes.every((p) => p.status === 'rejected')) throw partes[0].reason;
    const lugares = new Map();
    for (const l of partes.flatMap((p) => p.value || [])) {
      const nombre = simple(l.nombre);
      const puntos = (nombre === buscado ? 0 : nombre.startsWith(buscado) ? 2 : 4) + (/paraje/i.test(l.categoria) ? 3 : /entidad/i.test(l.categoria) ? 1 : 0);
      const clave = [nombre, l.departamento?.nombre, l.provincia.nombre].join('|');
      if (lugares.has(clave) && lugares.get(clave).puntos <= puntos) continue;
      lugares.set(clave, { puntos, nombre: l.nombre + ', ' + l.provincia.nombre, zona: l.departamento?.nombre || '', pos: l.centroide.lat + ',' + l.centroide.lon });
    }
    return [...lugares.values()].sort((a, b) => a.puntos - b.puntos).slice(0, 7);
  }

  async function km(desde, hasta) {
    const punto = (p) => p.split(',').reverse().join(',');
    const j = await pedir('https://routing.openstreetmap.de/routed-car/route/v1/driving/' + punto(desde) + ';' + punto(hasta) + '?overview=false');
    if (j.code !== 'Ok' || !(j.routes?.[0]?.distance >= 0)) throw new Error('sin ruta');
    return Math.round(j.routes[0].distance / 1000);
  }

  const enGoogle = (origen, destino) => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' +
    encodeURIComponent(origen + ', Argentina') + '&destination=' + encodeURIComponent(destino + ', Argentina');
  return { buscar, km, enGoogle };
})();
