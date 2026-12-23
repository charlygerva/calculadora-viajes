'use strict';
// Localidades: Georef (datos.gob.ar). Distancias: OSRM de FOSSGIS con datos de OpenStreetMap.
// Condiciones de FOSSGIS: citar la fuente y no más de un pedido por segundo; acá se pide solo al elegir localidades.
const Ruta = (() => {
  const GEOREF = 'https://apis.datos.gob.ar/georef/api/';
  const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const PROVINCIAS = ['buenos aires', 'catamarca', 'chaco', 'chubut', 'cordoba', 'corrientes', 'entre rios', 'formosa', 'jujuy', 'la pampa', 'la rioja',
    'mendoza', 'misiones', 'neuquen', 'rio negro', 'salta', 'san juan', 'san luis', 'santa cruz', 'santa fe', 'santiago del estero', 'tierra del fuego', 'tucuman'];
  const CAPITAL = ['caba', 'capital federal', 'buenos aires', 'ciudad de buenos aires', 'ciudad autonoma de buenos aires'];

  // "Campana, Buenos Aires" o "campana bs as" -> campana + buenos aires
  function separar(texto) {
    const t = simple(texto).replace(/[.,]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (bs as|bsas|pcia de buenos aires|provincia de buenos aires)$/, ' buenos aires');
    const provincia = PROVINCIAS.find((p) => t.endsWith(' ' + p));
    return provincia ? { nombre: t.slice(0, -provincia.length).trim(), provincia } : { nombre: t, provincia: '' };
  }
  async function pedir(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  // Ningún listado oficial está completo: a uno le falta Campana y otro ordena primero los parajes.
  async function buscar(texto) {
    const entero = simple(texto).replace(/[.,]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (CAPITAL.includes(entero)) return [{ nombre: 'Ciudad de Buenos Aires', zona: 'Capital Federal', pos: '-34.6037,-58.3816' }];
    const { nombre, provincia } = separar(texto);
    if (provincia) {
      const lugares = await consultar(nombre, provincia);
      if (lugares.length) return lugares;
    }
    return consultar(entero, '');
  }
  async function consultar(buscado, provincia) {
    const consulta = '?max=40&campos=nombre,provincia.nombre,departamento.nombre,centroide,categoria&nombre=' + encodeURIComponent(buscado) + (provincia ? '&provincia=' + encodeURIComponent(provincia) : '');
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

  // Km de cada tramo de un recorrido, en un solo pedido.
  async function tramos(puntos) {
    const lista = puntos.map((p) => p.split(',').reverse().join(',')).join(';');
    const j = await pedir('https://routing.openstreetmap.de/routed-car/route/v1/driving/' + lista + '?overview=false');
    const legs = j.routes?.[0]?.legs;
    if (j.code !== 'Ok' || legs?.length !== puntos.length - 1) throw new Error('sin ruta');
    return legs.map((l) => Math.round(l.distance / 1000));
  }

  const enGoogle = (origen, destino) => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=' +
    encodeURIComponent(origen + ', Argentina') + '&destination=' + encodeURIComponent(destino + ', Argentina');
  return { buscar, tramos, enGoogle };
})();
