const test = require('node:test');
const assert = require('node:assert/strict');
const { leerNumero, calcular } = require('./calculo.js');

const camion = { consumoCargado: '37', consumoVacio: '37', gasoil: '2.500', tipoChofer: 'porcentaje',
  chofer: '', desgaste: '', fijos: '', viajesMes: '', impuestos: '', margen: '20' };
const anelo = { kmCargado: '1.200', kmVacio: '1.200', toneladas: '30', tipoTarifa: 'total', tarifa: '2.200.000' };
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} != ${b}`);

test('números escritos a la argentina', () => {
  assert.equal(leerNumero('2.200.000'), 2200000);
  assert.equal(leerNumero('$ 1.234,50'), 1234.5);
  assert.equal(leerNumero('37,5'), 37.5);
  assert.equal(leerNumero('37.5'), 37.5);
  assert.equal(leerNumero('0'), 0);
  assert.equal(leerNumero(''), null);
  for (const malo of ['-5', 'abc', '1,2,3', '1.2.3']) assert.ok(Number.isNaN(leerNumero(malo)), malo);
});

test('Añelo pierde solo con el gasoil', () => {
  const r = calcular(anelo, camion);
  cerca(r.gastos.gasoil, 2220000);
  cerca(r.ganancia, -20000);
  assert.equal(r.veredicto, 'NO CONVIENE');
  assert.equal(r.faltan.length, 4);
});

test('viaje corto por tonelada', () => {
  const r = calcular({ kmCargado: '100', kmVacio: '100', toneladas: '30', tipoTarifa: 'tonelada', tarifa: '25.389' }, camion);
  cerca(r.flete, 761670);
  cerca(r.gastos.gasoil, 185000);
  assert.equal(r.veredicto, 'CONVIENE');
});

test('suma todos los gastos', () => {
  const r = calcular({ ...anelo, tarifa: '6.000.000', peajes: '100.000', otros: '50.000', comision: '5' },
    { ...camion, chofer: '15', desgaste: '200', fijos: '800.000', viajesMes: '4', impuestos: '3' });
  // 2.220.000 + 900.000 + 480.000 + 100.000 + 50.000 + 200.000 + 300.000 + 180.000
  cerca(r.costo, 4430000);
  cerca(r.ganancia, 1570000);
  assert.equal(r.faltan.length, 0);
});

test('chofer por km y por viaje', () => {
  cerca(calcular(anelo, { ...camion, tipoChofer: 'km', chofer: '100' }).gastos.chofer, 240000);
  cerca(calcular(anelo, { ...camion, tipoChofer: 'viaje', chofer: '300.000' }).gastos.chofer, 300000);
});

test('la tarifa mínima deja justo el margen deseado', () => {
  const cam = { ...camion, chofer: '15', desgaste: '150', impuestos: '3' };
  for (const tipoTarifa of ['tonelada', 'km', 'total']) {
    const v = { ...anelo, tipoTarifa, comision: '5' };
    const base = calcular(v, cam);
    const minimo = calcular({ ...v, tarifa: String(base.tarifaMinima) }, cam);
    cerca(minimo.ganancia, minimo.flete * 0.2);
    assert.equal(minimo.veredicto, 'CONVIENE');
    const empate = calcular({ ...v, tarifa: String(base.tarifaSinPerder) }, cam);
    cerca(empate.ganancia, 0);
    assert.equal(empate.veredicto, 'JUSTO');
  }
});

test('los días que ocupa el camión pesan en el veredicto', () => {
  const cam = { ...camion, cubierta: '300.000' };
  // 570 km: gasoil $527.250; quedan $246.000
  const v = { kmCargado: '285', kmVacio: '285', tipoTarifa: 'total', tarifa: '773.250' };
  const r = calcular(v, cam);
  cerca(r.ganancia, 246000);
  assert.equal(r.dias, 4);
  cerca(r.gananciaPorDia, 61500);
  assert.equal(r.veredicto, 'NO CONVIENE');
  const minimo = calcular({ ...v, tarifa: String(r.tarifaMinima) }, cam);
  cerca(minimo.ganancia, 400000);
  assert.equal(minimo.veredicto, 'CONVIENE');
  assert.equal(calcular({ ...v, dias: '2' }, cam).veredicto, 'CONVIENE');
  assert.equal(calcular(v, { ...cam, cubierta: '' }).veredicto, 'CONVIENE');
});

test('una cubierta de $770.000 cada 3 días', () => {
  const cam = { ...camion, cubierta: '770.000' };
  const v = { kmCargado: '285', kmVacio: '285', toneladas: '30', dias: '3', tipoTarifa: 'tonelada', tarifa: '25.775' };
  const r = calcular(v, cam);
  assert.equal(r.veredicto, 'NO CONVIENE');
  cerca(r.gananciaMinima, 770000);
  cerca(r.fleteConviene, 1297250);
  assert.equal(calcular({ ...v, tarifa: '43.242' }, cam).veredicto, 'CONVIENE');
});

test('datos vacíos, cero o imposibles dan error', () => {
  assert.ok(calcular({ tipoTarifa: 'total' }, camion).errores.length);
  assert.ok(calcular({ ...anelo, tarifa: '0' }, camion).errores.length);
  assert.ok(calcular({ ...anelo, tarifa: 'abc' }, camion).errores.length);
  assert.ok(calcular(anelo, { ...camion, chofer: '50', impuestos: '30' }).errores.length);
  assert.ok(calcular(anelo, { ...camion, fijos: '100.000' }).errores.length);
});
