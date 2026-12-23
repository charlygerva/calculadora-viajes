'use strict';
const $ = (id) => document.getElementById(id);
const CLAVE = 'calculadora-viajes';
const CAMION = { base: '', basePos: '', consumoCargado: '37', consumoVacio: '37', gasoil: '2.500', tipoChofer: 'porcentaje', chofer: '',
  desgaste: '', fijos: '', viajesMes: '', impuestos: '', margen: '20', cubierta: '770.000', meta: '1.200.000' };
const VIAJE = { origen: '', origenPos: '', destino: '', destinoPos: '', nombre: '', fecha: '', toneladas: '30', kmCargado: '', kmVacio: '', tipoTarifa: 'tonelada', tarifa: '',
  peajes: '', otros: '', comision: '', dias: '', plazo: '' };
const GASTOS = { gasoil: 'Gasoil', chofer: 'Chofer', desgaste: 'Cubiertas y arreglos', peajes: 'Peajes', otros: 'Otros',
  fijos: 'Parte de gastos fijos', comision: 'Comisión', impuestos: 'Impuestos' };

const numero = (n, dec = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: dec });
const pesos = (n) => { const r = Math.round(n) || 0; return (r < 0 ? '-$' : '$') + numero(Math.abs(r)); };
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nombreDe = (v) => v.nombre || (v.origen && v.destino ? v.origen + ' → ' + v.destino : 'Viaje sin nombre');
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
  $('form-viaje').elements.dias.placeholder = r.diasEstimados ? 'Estimado: ' + r.diasEstimados : '';
  if (r.errores.length) return;
  $('veredicto').textContent = r.veredicto;
  $('veredicto').className = r.veredicto.split(' ')[0];
  $('faltan').hidden = !r.faltan.length;
  $('faltan').textContent = 'Falta cargar en Mi camión: ' + r.faltan.join(', ') + '. El resultado es optimista: la ganancia real sería menor.';
  $('titulo-ganancia').textContent = r.ganancia < 0 ? 'Perdés' : 'Te queda';
  $('ganancia').textContent = pesos(Math.abs(r.ganancia));
  $('por-km').textContent = pesos(r.gananciaPorKm) + ' por km, sobre ' + numero(r.km, 1) + ' km en total';
  $('por-dia').textContent = pesos(r.gananciaPorDia) + ' por día, con el camión ocupado ' + numero(r.dias, 1) + (r.dias === 1 ? ' día' : ' días') +
    (r.minimoPorDia ? '. Para que quede una cubierta cada 3 días, tienen que ser ' + pesos(r.minimoPorDia) + ' por día.' : '.');
  $('minima').textContent = 'Para no perder: ' + haciaArriba(r.tarifaSinPerder) + unidad(actual) + '. Para que valga la pena: ' + haciaArriba(r.tarifaMinima) + unidad(actual) + '.';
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
    const nombre = nombreDe(g.viaje);
    const titulo = Object.assign(document.createElement('h3'), { textContent: nombre });
    const info = Object.assign(document.createElement('p'), { textContent: g.viaje.fecha.split('-').reverse().join('/') + ' · ' + r.veredicto + ' · ' + (r.ganancia < 0 ? 'Pérdida ' : 'Ganancia ') + pesos(Math.abs(r.ganancia)) });
    const etiqueta = Object.assign(document.createElement('label'), { className: 'check' });
    const check = Object.assign(document.createElement('input'), { type: 'checkbox', checked: g.hecho });
    check.onchange = () => { g.hecho = check.checked; guardarDatos(); mostrarViajes(); };
    etiqueta.append(check, 'Realizado');
    const botones = Object.assign(document.createElement('div'), { className: 'botones' });
    const duplicar = Object.assign(document.createElement('button'), { textContent: 'Duplicar' });
    duplicar.onclick = () => { actual = { ...g.viaje, fecha: hoy() }; llenar($('form-viaje'), actual); cerrarRuta(); ir('calcular'); };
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

$('form-viaje').oninput = (e) => { if (!e.target.name) return; actual[e.target.name] = e.target.value; mostrarResultado(); };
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
$('limpiar').onclick = () => { actual = nuevoViaje(); llenar($('form-viaje'), actual); cerrarRuta(); mostrarResultado(); };
// --- Origen, destino y km automáticos ---
let tramos = null; // km que puso la app: { ida, cargado, vuelta }; null si no hay ruta calculada
const CAMPOS_LUGAR = ['origen', 'destino', 'base'];
const duenio = (campo) => (campo === 'base' ? datos.camion : actual); // la base es del camión, no del viaje
let pedidoRuta = 0;
const opciones = (campo) => document.querySelector('[data-para=' + campo + ']');
function ponerKm(cargado, vacio) {
  Object.assign(actual, { kmCargado: cargado, kmVacio: vacio });
  llenar($('form-viaje'), { kmCargado: cargado, kmVacio: vacio });
  mostrarResultado();
}
function cerrarRuta() {
  pedidoRuta++; tramos = null;
  $('ruta').hidden = true;
  for (const campo of CAMPOS_LUGAR) { buscador[campo].turno++; clearTimeout(buscador[campo].espera); opciones(campo).hidden = true; }
}
function mostrarTramos() {
  const { base } = datos.camion, t = tramos, vuelve = $('vuelvo-vacio').checked;
  ponerKm(numero(t.cargado), numero(t.ida + (vuelve ? t.vuelta : 0)));
  $('ruta-texto').textContent = (t.conBase ? base + ' → ' + actual.origen + ': ' + numero(t.ida) + ' km vacío. ' : '') +
    actual.origen + ' → ' + actual.destino + ': ' + numero(t.cargado) + ' km cargado. ' +
    (vuelve ? 'Vuelta a ' + (t.conBase ? base : actual.origen) + ': ' + numero(t.vuelta) + ' km vacío. ' : '') +
    (t.conBase ? '' : 'Falta sumar los km hasta la carga: poné en Mi camión dónde está guardado. ') +
    'Se mide entre los centros de las localidades: si vas a un pozo o a un campo, sumá esos km a mano.';
}
const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function calcularRuta() {
  const pedido = ++pedidoRuta;
  if (!actual.origenPos || !actual.destinoPos) return;
  if (tramos) { tramos = null; ponerKm('', ''); } // no mezclar km viejos con la localidad nueva
  $('ruta').hidden = false; $('reintentar').hidden = true;
  $('ruta-google').href = Ruta.enGoogle(actual.origen, actual.destino);
  $('ruta-texto').textContent = 'Calculando los km…';
  // El servicio admite un pedido por segundo. Si falla, se insiste dos veces.
  for (let intento = 0; intento < 3; intento++) {
    await pausa(1000);
    if (pedido !== pedidoRuta) return;
    try {
      const { basePos } = datos.camion;
      const km = await Ruta.tramos(basePos ? [basePos, actual.origenPos, actual.destinoPos, basePos] : [actual.origenPos, actual.destinoPos]);
      if (pedido !== pedidoRuta) return;
      tramos = basePos ? { conBase: true, ida: km[0], cargado: km[1], vuelta: km[2] } : { conBase: false, ida: 0, cargado: km[0], vuelta: km[0] };
      mostrarTramos();
      return;
    } catch { /* se reintenta */ }
  }
  if (pedido !== pedidoRuta) return;
  $('ruta-texto').textContent = 'No se pudieron calcular los km. Revisá la conexión y tocá Reintentar.';
  $('reintentar').hidden = false;
}
$('reintentar').onclick = calcularRuta;
const buscador = { origen: { turno: 0 }, destino: { turno: 0 }, base: { turno: 0 } };
function avisar(caja, texto) { caja.replaceChildren(Object.assign(document.createElement('p'), { className: 'suave', textContent: texto })); caja.hidden = false; }
for (const campo of CAMPOS_LUGAR) {
  const b = buscador[campo], caja = opciones(campo), entrada = $(campo === 'base' ? 'form-camion' : 'form-viaje').elements[campo];
  const tomar = (l) => { Object.assign(duenio(campo), { [campo]: l.nombre.slice(0, 80), [campo + 'Pos']: l.pos }); if (campo === 'base') guardarDatos(); calcularRuta(); };
  const cerrar = () => { entrada.value = duenio(campo)[campo]; caja.hidden = true; };
  const buscar = async () => {
    const turno = b.turno;
    avisar(caja, 'Buscando…');
    let lugares;
    try { lugares = await Ruta.buscar(entrada.value); }
    catch { if (turno === b.turno) avisar(caja, 'No se pudo buscar. Revisá la conexión y volvé a escribir la localidad.'); return; }
    if (turno !== b.turno) return;
    if (!lugares.length) return avisar(caja, 'No encontré esa localidad. Fijate cómo está escrita o probá con otra cercana.');
    // Se toma la primera sin esperar que la toquen; la lista queda para cambiarla.
    tomar(lugares[0]);
    avisar(caja, 'Tomé la primera. Si es otra, tocala:');
    caja.append(...lugares.map((l) => {
      const boton = Object.assign(document.createElement('button'), { type: 'button', textContent: l.nombre });
      if (l.zona) boton.append(Object.assign(document.createElement('small'), { textContent: 'Zona: ' + l.zona }));
      boton.onclick = () => { if (duenio(campo)[campo + 'Pos'] !== l.pos) tomar(l); cerrar(); };
      return boton;
    }));
    if (lugares.length === 1 || document.activeElement !== entrada) cerrar();
  };
  entrada.addEventListener('input', () => {
    b.turno++;
    clearTimeout(b.espera);
    const habiaRuta = tramos || (actual.origenPos && actual.destinoPos);
    duenio(campo)[campo + 'Pos'] = '';
    caja.replaceChildren(); caja.hidden = true;
    pedidoRuta++; $('ruta').hidden = true;
    // Los km de la ruta anterior ya no corresponden.
    if (habiaRuta) { tramos = null; ponerKm('', ''); }
    if (campo === 'base' && !entrada.value.trim()) calcularRuta();
    if (entrada.value.trim().length >= 3) b.espera = setTimeout(buscar, 600);
  });
  caja.addEventListener('mousedown', (e) => e.preventDefault()); // que tocar la lista no la cierre antes de elegir
  entrada.addEventListener('blur', (e) => { if (duenio(campo)[campo + 'Pos'] && !caja.contains(e.relatedTarget)) cerrar(); });
  entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter' && duenio(campo)[campo + 'Pos']) cerrar(); });
}
$('vuelvo-vacio').onchange = () => {
  if (tramos) mostrarTramos();
  else if (actual.origenPos && actual.destinoPos) calcularRuta();
  else ponerKm(actual.kmCargado, $('vuelvo-vacio').checked ? actual.kmCargado : '');
};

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
  const texto = [nombreDe(actual), numero(r.km, 1) + ' km en total', 'Flete: ' + pesos(r.flete), 'Gastos: ' + pesos(r.costo),
    (r.ganancia < 0 ? 'Pérdida: ' : 'Ganancia: ') + pesos(Math.abs(r.ganancia)), pesos(r.gananciaPorDia) + ' por día (' + numero(r.dias, 1) + ' días)', 'Resultado: ' + r.veredicto,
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
