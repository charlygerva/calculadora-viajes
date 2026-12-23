'use strict';
const $ = (id) => document.getElementById(id);
const CLAVE = 'calculadora-viajes';
const CAMION = { consumoCargado: '37', consumoVacio: '37', gasoil: '2.500', tipoChofer: 'porcentaje', chofer: '',
  desgaste: '', fijos: '', viajesMes: '', impuestos: '', margen: '20', meta: '1.200.000' };
const VIAJE = { nombre: '', fecha: '', toneladas: '30', kmCargado: '', kmVacio: '', tipoTarifa: 'tonelada', tarifa: '',
  peajes: '', otros: '', comision: '', plazo: '' };
const GASTOS = { gasoil: 'Gasoil', chofer: 'Chofer', desgaste: 'Cubiertas y arreglos', peajes: 'Peajes', otros: 'Otros',
  fijos: 'Parte de gastos fijos', comision: 'Comisión', impuestos: 'Impuestos' };

const numero = (n, dec = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: dec });
const pesos = (n) => { const r = Math.round(n) || 0; return (r < 0 ? '-$' : '$') + numero(Math.abs(r)); };
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nuevoViaje = () => ({ ...VIAJE, fecha: hoy() });

// Arma datos seguros a partir de lo guardado o importado; tira error si no es una copia de esta app.
function validar(d) {
  if (!d || typeof d !== 'object' || !d.camion || !Array.isArray(d.viajes)) throw new Error('formato');
  const textos = (base, o) => Object.fromEntries(Object.keys(base).map((k) => [k, typeof o?.[k] === 'string' ? o[k].slice(0, 80) : base[k]]));
  const camion = (o) => { const c = textos(CAMION, o); if (!['porcentaje', 'km', 'viaje'].includes(c.tipoChofer)) c.tipoChofer = 'porcentaje'; return c; };
  const viaje = (o) => { const v = textos(VIAJE, o); if (!['tonelada', 'km', 'total'].includes(v.tipoTarifa)) v.tipoTarifa = 'tonelada'; return v; };
  return {
    camion: camion(d.camion),
    viajes: d.viajes.map((g) => ({ viaje: viaje(g?.viaje), camion: camion(g?.camion), hecho: g?.hecho === true }))
      .filter((g) => !Calculo.calcular(g.viaje, g.camion).errores.length),
  };
}

let datos = { camion: { ...CAMION }, viajes: [] };
let bloqueado = false; // si lo guardado no se puede leer, no lo pisamos
try {
  const crudo = localStorage.getItem(CLAVE);
  if (crudo) datos = validar(JSON.parse(crudo));
} catch {
  bloqueado = true;
  alert('No se pudieron leer los datos guardados. No se van a borrar, pero los cambios de ahora no se guardarán. Podés importar una copia de seguridad.');
}
let actual = nuevoViaje();

function guardarDatos() {
  if (bloqueado) return false;
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); return true; }
  catch { alert('No se pudo guardar en este dispositivo.'); return false; }
}
function llenar(form, valores) { for (const k in valores) if (form.elements[k]) form.elements[k].value = valores[k]; }
function unidad(v) { return { tonelada: ' por tonelada', km: ' por km cargado', total: ' por el viaje' }[v.tipoTarifa]; }
// Redondea hacia arriba: una tarifa mínima redondeada para abajo daría pérdida.
const haciaArriba = (n) => '$' + numero(Math.ceil(n - 1e-6));

function mostrarResultado() {
  const r = Calculo.calcular(actual, datos.camion);
  $('errores').replaceChildren(...r.errores.map((e) => Object.assign(document.createElement('p'), { textContent: e })));
  $('detalle').hidden = r.errores.length > 0;
  if (r.errores.length) return;
  $('veredicto').textContent = r.veredicto;
  $('veredicto').className = r.veredicto.split(' ')[0];
  $('faltan').hidden = !r.faltan.length;
  $('faltan').textContent = 'Falta cargar en Mi camión: ' + r.faltan.join(', ') + '. El resultado es optimista: la ganancia real sería menor.';
  $('titulo-ganancia').textContent = r.ganancia < 0 ? 'Perdés' : 'Te queda';
  $('ganancia').textContent = pesos(Math.abs(r.ganancia));
  $('por-km').textContent = pesos(r.gananciaPorKm) + ' por km, sobre ' + numero(r.km, 1) + ' km en total';
  $('minima').textContent = 'Para no perder: ' + haciaArriba(r.tarifaSinPerder) + unidad(actual) + '. Para ganar lo que querés: ' + haciaArriba(r.tarifaMinima) + unidad(actual) + '.';
  $('adelanto').hidden = !r.plazo;
  $('adelanto').textContent = 'Tenés que adelantar unos ' + pesos(r.adelanto) + ' y esperar ' + numero(r.plazo) + ' días para cobrar.';
  const filas = [['Flete', r.flete], ...Object.keys(GASTOS).filter((k) => r.gastos[k]).map((k) => [GASTOS[k] + (k === 'gasoil' ? ' (' + numero(r.litros) + ' L)' : ''), -r.gastos[k]])];
  $('desglose').replaceChildren(...filas.map(([nombre, valor]) => {
    const div = document.createElement('div');
    div.append(Object.assign(document.createElement('dt'), { textContent: nombre }), Object.assign(document.createElement('dd'), { textContent: pesos(valor) }));
    return div;
  }));
}

function mostrarViajes() {
  const mes = $('mes').value;
  const delMes = datos.viajes.filter((g) => g.viaje.fecha.startsWith(mes));
  const ganancia = (g) => Calculo.calcular(g.viaje, g.camion).ganancia;
  const total = delMes.filter((g) => g.hecho).reduce((s, g) => s + ganancia(g), 0);
  const meta = Calculo.leerNumero(datos.camion.meta) || 0;
  $('total-mes').textContent = pesos(total);
  $('progreso').hidden = !meta;
  $('progreso').value = meta ? Math.max(0, Math.min(1, total / meta)) : 0;
  $('texto-meta').textContent = 'Ganancia de viajes realizados.' + (meta ? (total >= meta ? ' Llegaste a la meta de ' + pesos(meta) + '.' : ' Faltan ' + pesos(meta - total) + ' para la meta de ' + pesos(meta) + '.') : '');
  if (!delMes.length) {
    $('lista').replaceChildren(Object.assign(document.createElement('p'), { className: 'caja', textContent: 'No hay viajes guardados en este mes.' }));
    return;
  }
  delMes.sort((a, b) => b.viaje.fecha.localeCompare(a.viaje.fecha));
  $('lista').replaceChildren(...delMes.map((g) => {
    const r = Calculo.calcular(g.viaje, g.camion);
    const caja = Object.assign(document.createElement('article'), { className: 'caja viaje' });
    caja.style.marginBottom = '14px';
    const nombre = g.viaje.nombre || 'Viaje sin nombre';
    const titulo = Object.assign(document.createElement('h3'), { textContent: nombre });
    const info = Object.assign(document.createElement('p'), { textContent: g.viaje.fecha.split('-').reverse().join('/') + ' · ' + r.veredicto + ' · ' + (r.ganancia < 0 ? 'Pérdida ' : 'Ganancia ') + pesos(Math.abs(r.ganancia)) });
    const etiqueta = Object.assign(document.createElement('label'), { className: 'check' });
    const check = Object.assign(document.createElement('input'), { type: 'checkbox', checked: g.hecho });
    check.onchange = () => { g.hecho = check.checked; guardarDatos(); mostrarViajes(); };
    etiqueta.append(check, 'Realizado');
    const botones = Object.assign(document.createElement('div'), { className: 'botones' });
    const duplicar = Object.assign(document.createElement('button'), { textContent: 'Duplicar' });
    duplicar.onclick = () => { actual = { ...g.viaje, fecha: hoy() }; llenar($('form-viaje'), actual); ir('calcular'); };
    const borrar = Object.assign(document.createElement('button'), { textContent: 'Borrar' });
    borrar.onclick = () => { if (confirm('¿Borrar "' + nombre + '"?')) { datos.viajes.splice(datos.viajes.indexOf(g), 1); guardarDatos(); mostrarViajes(); } };
    botones.append(duplicar, borrar);
    caja.append(titulo, info, etiqueta, botones);
    return caja;
  }));
}

function ir(seccion) {
  for (const b of document.querySelectorAll('nav button')) {
    const activa = b.dataset.ir === seccion;
    $(b.dataset.ir).hidden = !activa;
    if (activa) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (seccion === 'calcular') mostrarResultado();
  if (seccion === 'viajes') mostrarViajes();
  scrollTo(0, 0);
}
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => ir(b.dataset.ir); });

$('form-viaje').oninput = (e) => { actual[e.target.name] = e.target.value; mostrarResultado(); };
$('form-camion').oninput = (e) => { datos.camion[e.target.name] = e.target.value; guardarDatos(); };
for (const form of [$('form-viaje'), $('form-camion')]) {
  form.onsubmit = (e) => e.preventDefault();
  // Al salir del campo, muestra los miles con punto.
  form.addEventListener('focusout', (e) => {
    if (!e.target.inputMode) return;
    const n = Calculo.leerNumero(e.target.value);
    if (n === null || Number.isNaN(n)) return;
    const valor = numero(n, 2);
    if (valor === e.target.value) return;
    e.target.value = valor;
    form.oninput(e);
  });
}
$('limpiar').onclick = () => { actual = nuevoViaje(); llenar($('form-viaje'), actual); mostrarResultado(); };
$('mes').onchange = () => { if (!$('mes').value) $('mes').value = hoy().slice(0, 7); mostrarViajes(); };

$('guardar').onclick = () => {
  if (!actual.fecha) { actual.fecha = hoy(); llenar($('form-viaje'), actual); }
  datos.viajes.push({ viaje: { ...actual }, camion: { ...datos.camion }, hecho: false });
  if (!guardarDatos()) { datos.viajes.pop(); if (bloqueado) alert('No se guardó: primero importá una copia de seguridad.'); return; }
  $('mes').value = actual.fecha.slice(0, 7);
  ir('viajes');
};
$('compartir').onclick = () => {
  const r = Calculo.calcular(actual, datos.camion);
  const texto = [actual.nombre || 'Viaje', numero(r.km, 1) + ' km en total', 'Flete: ' + pesos(r.flete), 'Gastos: ' + pesos(r.costo),
    (r.ganancia < 0 ? 'Pérdida: ' : 'Ganancia: ') + pesos(Math.abs(r.ganancia)), 'Resultado: ' + r.veredicto,
    ...(r.faltan.length ? ['Falta contar: ' + r.faltan.join(', ')] : [])].join('\n');
  open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
};
$('exportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'viajes-' + hoy() + '.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('importar').onclick = () => $('archivo').click();
$('archivo').onchange = async () => {
  const archivo = $('archivo').files[0];
  if (!archivo) return;
  try {
    const nuevos = validar(JSON.parse(await archivo.text()));
    if (!confirm('La copia tiene ' + nuevos.viajes.length + ' viajes. Va a reemplazar los ' + datos.viajes.length + ' de este dispositivo. ¿Seguir?')) return;
    datos = nuevos; bloqueado = false;
    llenar($('form-camion'), datos.camion);
    if (guardarDatos()) alert('Copia importada.');
  } catch { alert('Ese archivo no es una copia válida de esta app.'); }
  finally { $('archivo').value = ''; }
};

llenar($('form-camion'), datos.camion);
llenar($('form-viaje'), actual);
$('mes').value = hoy().slice(0, 7);
mostrarResultado();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
