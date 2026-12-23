// Fórmulas puras: las usan la app (window.Calculo) y las pruebas (require).
(function (raiz) {
  // Acepta "2.200.000", "37,5" y "37.5". Vacío = null. Inválido o negativo = NaN.
  function leerNumero(texto) {
    const t = String(texto ?? '').replace(/[\s$%]/g, '');
    if (t === '') return null;
    let n = t;
    if (t.includes(',')) {
      if (!/^(\d+|\d{1,3}(\.\d{3})+),\d*$/.test(t)) return NaN;
      n = t.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
      n = t.replace(/\./g, '');
    }
    return /^\d+(\.\d*)?$/.test(n) ? Number(n) : NaN;
  }

  const CAMPOS_VIAJE = {
    kmCargado: 'km cargado', kmVacio: 'km vacío', toneladas: 'toneladas', tarifa: 'tarifa',
    peajes: 'peajes', otros: 'otros gastos', comision: 'comisión', dias: 'días que ocupa el viaje', plazo: 'plazo de cobro',
  };
  const CAMPOS_CAMION = {
    consumoCargado: 'consumo cargado', consumoVacio: 'consumo vacío', gasoil: 'precio del gasoil',
    chofer: 'chofer', desgaste: 'desgaste por km', fijos: 'gastos fijos del mes',
    viajesMes: 'viajes por mes', impuestos: 'impuestos', margen: 'margen deseado', cubierta: 'precio de la cubierta',
  };

  function calcular(viaje, camion) {
    const errores = [];
    const v = {}, c = {};
    for (const [campos, origen, destino] of [[CAMPOS_VIAJE, viaje, v], [CAMPOS_CAMION, camion, c]]) {
      for (const k in campos) {
        const n = leerNumero(origen[k]);
        if (Number.isNaN(n)) errores.push('Revisá el número de ' + campos[k] + '.');
        destino[k] = n || 0;
      }
    }

    const km = v.kmCargado + v.kmVacio;
    if (!km) errores.push('Faltan los km: escribí la localidad de origen y la de destino, y se calculan solos.');
    if (!v.tarifa) errores.push('Poné la tarifa que te ofrecen.');
    if (viaje.tipoTarifa === 'tonelada' && !v.toneladas) errores.push('Poné las toneladas.');
    if (viaje.tipoTarifa === 'km' && km && !v.kmCargado) errores.push('Poné los km cargado: la tarifa es por km cargado.');
    if (!c.gasoil) errores.push('Poné el precio del gasoil en Mi camión.');
    if (v.kmCargado && !c.consumoCargado) errores.push('Poné el consumo cargado en Mi camión.');
    if (v.kmVacio && !c.consumoVacio) errores.push('Poné el consumo vacío en Mi camión.');
    if (c.fijos && !c.viajesMes) errores.push('Poné cuántos viajes hacés por mes en Mi camión.');

    const pctChofer = camion.tipoChofer === 'porcentaje' ? c.chofer : 0;
    const porcentajes = (pctChofer + v.comision + c.impuestos) / 100;
    const margen = c.margen / 100;
    if (porcentajes + margen >= 1) errores.push('Los porcentajes (chofer, comisión, impuestos y margen) suman 100% o más.');
    if (errores.length) return { errores };

    const unidades = { tonelada: v.toneladas, km: v.kmCargado, total: 1 }[viaje.tipoTarifa];
    const flete = v.tarifa * unidades;
    const litros = (v.kmCargado * c.consumoCargado + v.kmVacio * c.consumoVacio) / 100;
    const gastos = {
      gasoil: litros * c.gasoil,
      chofer: { porcentaje: flete * pctChofer / 100, km: c.chofer * km, viaje: c.chofer }[camion.tipoChofer],
      desgaste: c.desgaste * km,
      peajes: v.peajes,
      otros: v.otros,
      fijos: c.fijos ? c.fijos / c.viajesMes : 0,
      comision: flete * v.comision / 100,
      impuestos: flete * c.impuestos / 100,
    };
    const costo = Object.values(gastos).reduce((a, b) => a + b, 0);
    const costoSinPorcentajes = costo - flete * porcentajes;
    const ganancia = flete - costo;
    const fleteSinPerder = costoSinPorcentajes / (1 - porcentajes);
    const fleteMinimo = costoSinPorcentajes / (1 - porcentajes - margen);
    // Si no se cargan los días: 500 km por día más 2 días para cargar, esperar y descargar.
    const diasEstimados = Math.ceil(km / 500) + 2;
    const dias = v.dias || diasEstimados;
    // Regla del dueño: cada 3 días de viaje tiene que quedar limpio el valor de una cubierta.
    const minimoPorDia = c.cubierta / 3;
    const gananciaMinima = minimoPorDia * dias;
    const fleteConviene = Math.max(fleteMinimo, (costoSinPorcentajes + gananciaMinima) / (1 - porcentajes));
    const tolerancia = 0.01; // un centavo, por redondeo de decimales

    // Sin cargar (vacío) no es lo mismo que cero: el cero es una decisión.
    const faltan = ['chofer', 'desgaste', 'fijos', 'impuestos']
      .filter((k) => leerNumero(camion[k]) === null).map((k) => CAMPOS_CAMION[k]);

    return {
      errores, km, flete, litros, gastos, costo, ganancia, faltan,
      gananciaPorKm: ganancia / km,
      dias, diasEstimados, gananciaMinima, minimoPorDia, gananciaPorDia: ganancia / dias,
      fleteSinPerder, fleteConviene,
      tarifaSinPerder: fleteSinPerder / unidades,
      tarifaMinima: fleteConviene / unidades,
      plazo: v.plazo,
      adelanto: gastos.gasoil + gastos.chofer + gastos.peajes + gastos.otros,
      veredicto: ganancia < -tolerancia || ganancia + tolerancia < gananciaMinima ? 'NO CONVIENE'
        : ganancia + tolerancia < flete * margen || ganancia <= tolerancia ? 'JUSTO' : 'CONVIENE',
    };
  }

  const api = { leerNumero, calcular };
  if (typeof module !== 'undefined') module.exports = api;
  else raiz.Calculo = api;
})(this);
