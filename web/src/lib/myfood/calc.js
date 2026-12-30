// COPIA GENERADA por scripts/sync-myfood.mjs desde el proyecto MyFood. No editar aquí.
// Las mismas cuentas que la app (domain/Estadisticas.kt, Analisis.kt y Aportaciones.kt).
// pruebas/calc.test.mjs compara los resultados de las dos con los mismos datos.
export const CAMPOS = ['kcal', 'grasas', 'saturadas', 'hidratos', 'azucares', 'fibra', 'proteinas', 'sal'];
export const LIBRE = 1, PROPIO = 0, SIN = 2, PARTE = 3;
export const COMIDAS = ['Desayuno', 'Comida', 'Cena', 'Snacks'];

// ---- fechas «AAAA-MM-DD» ------------------------------------------------------------------
export const fecha = (t) => new Date(`${t}T00:00:00Z`);
export const texto = (d) => d.toISOString().slice(0, 10);
export const masDias = (t, n) => { const d = fecha(t); d.setUTCDate(d.getUTCDate() + n); return texto(d); };
export const diaSemana = (t) => fecha(t).getUTCDay() || 7;
const primeroDeMes = (t, mas = 0) => { const d = fecha(t); return texto(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mas, 1))); };
const finDeMes = (t) => masDias(primeroDeMes(t, 1), -1);

export function rango(periodo, t) {
  if (periodo === 'dia') return [t, t];
  if (periodo === 'semana') { const a = masDias(t, 1 - diaSemana(t)); return [a, masDias(a, 6)]; }
  if (periodo === 'mes') return [primeroDeMes(t), finDeMes(t)];
  if (periodo === 'trimestre') return [primeroDeMes(t, -2), finDeMes(t)];
  return [`${t.slice(0, 4)}-01-01`, `${t.slice(0, 4)}-12-31`];
}

export function mover(periodo, t, pasos) {
  if (periodo === 'dia') return masDias(t, pasos);
  if (periodo === 'semana') return masDias(t, 7 * pasos);
  const meses = { mes: 1, trimestre: 3, anio: 12 }[periodo] * pasos;
  const inicio = primeroDeMes(t, meses);
  const dia = Math.min(+t.slice(8), +finDeMes(inicio).slice(8));
  return masDias(inicio, dia - 1);
}

/** Mueve el periodo sin pasar de hoy: desde una semana pasada, «3 meses» adelante no puede caer en el futuro. */
export function moverHasta(periodo, t, pasos, hoy) {
  const a = mover(periodo, t, pasos);
  return hoy && a > hoy ? hoy : a;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «Del 1 al 31 de diciembre»; el año solo si no es el de hoy o si cambia. */
export function textoFechas(desde, hasta, hoy) {
  const larga = (t) => `${+t.slice(8)} de ${MESES[+t.slice(5, 7) - 1]}`;
  const anio = (t) => (t.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${t.slice(0, 4)}`);
  if (desde === hasta) return `El ${larga(desde)}${anio(desde)}`;
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return `Del ${+desde.slice(8)} al ${larga(hasta)}${anio(hasta)}`;
  if (desde.slice(0, 4) === hasta.slice(0, 4)) return `Del ${larga(desde)} al ${larga(hasta)}${anio(hasta)}`;
  return `Del ${larga(desde)} de ${desde.slice(0, 4)} al ${larga(hasta)} de ${hasta.slice(0, 4)}`;
}

/** La fecha de España, sea cual sea la zona del ordenador. */
export const fechaEspana = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

/** El día en curso: hoy en España, o el del envío si el móvil ya va por delante. Los anteriores están terminados. */
export function diaEnCurso(datos, ahora = new Date()) {
  const aqui = fechaEspana(ahora);
  return datos?.hoy > aqui ? datos.hoy : aqui;
}

// ---- valores imposibles o dudosos ---------------------------------------------------------
const NOMBRE_CAMPO = { kcal: 'Calorías', grasas: 'Grasas', saturadas: 'Saturadas', hidratos: 'Hidratos', azucares: 'Azúcares', fibra: 'Fibra', proteinas: 'Proteínas', sal: 'Sal' };
const MASA = ['grasas', 'hidratos', 'fibra', 'proteinas', 'sal'];
const ALCOHOL = /\b(cerveza|vino|licor|ron|ginebra|vodka|whisky|sidra|cava|champan|vermut|vermouth|orujo|tinto|lager|ipa|sangria|brandy|tequila|anis)\b/;
const POLIOLES = /sin azucar|\bchicle|caramelo|\blight\b|\bzero\b|edulcorante|polialcohol|eritritol|xilitol|maltitol|stevia/;
const SOSA = /\b(leche|yogur|yoghourt|kefir|batido|bebida|zumo|nectar|refresco|agua|infusion|cafe|te)\b/;
const SALADO = /queso|salsa|caldo|sopa|polvo|gazpacho|salmorejo|aceitun|vinagre|crema de|jamon/;
const cifraCorta = (v) => String(+v.toFixed(Math.abs(v) < 1 ? 3 : 2)).replace('.', ',');
const sinComa = (v, normal, tope) => [10, 100, 1000].map((d) => v / d).filter((x) => x <= tope)
  .sort((a, b) => Math.abs(Math.log(a / normal)) - Math.abs(Math.log(b / normal)))[0] ?? null;

/**
 * Lo que no puede ser (`imposible`) o huele mal en unos valores por 100. `campo` es el que se señala y `campos`
 * los que dejan de contar para decir que se supera un límite. Igual que `Revisar` en la app.
 */
export function revisar(n, nombre, grupo, porMl) {
  const out = [];
  const texto = String(nombre).normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
  const hay = (c) => n[c] !== null && n[c] !== undefined;
  const poner = (campo, campos, imposible, aviso, probable) => out.push({ campo, campos, imposible, texto: aviso, probable });
  for (const c of CAMPOS) {
    if (!hay(c)) continue;
    const v = n[c];
    const tope = c === 'kcal' ? 900 : 100;
    if (v < 0) poner(c, [c], true, `${NOMBRE_CAMPO[c]}: no puede ser negativo.`, -v);
    else if (v > tope) {
      const kj = Math.round(v / 4.184);
      poner(c, [c], true, c === 'kcal' ? 'Más de 900 kcal por 100 es imposible (¿son kJ?).' : `${NOMBRE_CAMPO[c]}: más de 100 g por cada 100 es imposible.`,
        c === 'kcal' ? (kj <= tope ? kj : null) : sinComa(v, c === 'sal' ? 0.5 : 10, tope));
    }
  }
  const dentro = (campo, tope, aviso) => {
    // medio gramo de margen: las tablas redondean cada cifra por su lado
    if (hay(campo) && hay(tope) && n[campo] > n[tope] + 0.5) poner(campo, [campo], true, aviso, n[campo] / 10 <= n[tope] + 0.5 ? n[campo] / 10 : null);
  };
  dentro('saturadas', 'grasas', 'Las saturadas superan a las grasas totales.');
  dentro('azucares', 'hidratos', 'Los azúcares superan a los hidratos.');
  const masa = MASA.reduce((t, c) => t + (n[c] ?? 0), 0);
  if (masa > 105 && !out.some((p) => p.imposible && MASA.includes(p.campo))) {
    const mayor = MASA.reduce((a, b) => ((n[b] ?? 0) > (n[a] ?? 0) ? b : a));
    poner(mayor, MASA, true, `Grasas, hidratos, fibra, proteínas y sal suman ${cifraCorta(masa)} g por cada 100: es imposible.`, null);
  }
  if (['kcal', 'grasas', 'hidratos', 'proteinas'].every(hay) && n.kcal >= 0 && n.kcal <= 900) {
    const esperado = 9 * n.grasas + 4 * n.hidratos + 4 * n.proteinas + 2 * (n.fibra ?? 0);
    // el alcohol suma calorías que no salen de los macros; los polialcoholes, hidratos que casi no suman
    const minimo = POLIOLES.test(texto) ? esperado - 4 * Math.max(0, n.hidratos - (n.azucares ?? 0)) : esperado;
    const margen = Math.max(20, esperado * 0.25);
    if ((n.kcal - esperado > margen && !ALCOHOL.test(texto)) || minimo - n.kcal > margen) {
      poner('kcal', ['kcal'], false, `Las calorías no cuadran con los macros: salen unas ${Math.round(esperado)} kcal.`, Math.round(esperado));
    }
  }
  const pocaSal = !SALADO.test(texto) && (grupo === 'FRU' || SOSA.test(texto) || (porMl && grupo !== 'ACE'));
  if (hay('sal') && n.sal > 1 && n.sal <= 100 && pocaSal) {
    const probable = sinComa(n.sal, 0.1, 1);
    poner('sal', ['sal'], false, `${cifraCorta(n.sal)} g de sal por 100 es mucho para este alimento.${probable === null ? '' : ` ¿Querías decir ${cifraCorta(probable)} g?`}`, probable);
  }
  return out;
}

/** Los campos que no sirven para decir que se supera un límite; con `aceptado` ya di por bueno lo dudoso. */
export const dudosos = (problemas, aceptado) => new Set(problemas.filter((p) => p.imposible || !aceptado).flatMap((p) => p.campos));

/**
 * Los campos en que lo anotado de un alimento está mal y su ficha ya no. [apuntes] son los de `preparar`.
 * Igual que `Revisar.anotadoMal` en la app.
 */
export function anotadoMal(ficha, propios, apuntes) {
  const enFicha = new Set(propios.flatMap((p) => p.campos));
  return CAMPOS.filter((c, i) => !enFicha.has(c) && ficha.n[i] !== null && apuntes.some((a) => a.revisar?.has(c)
    && (a.n[c] === null || Math.abs((a.n[c] * 100) / a.cantidad - ficha.n[i]) > 0.01)));
}

/** El valor de un apunte para juzgar un límite: si está por revisar, no se sabe. */
const fiable = (campo, valor = (a) => a.n[campo]) => (a) => (a.revisar?.has(campo) ? null : valor(a));
const porRevisar = (r, campo) => nombresDe(r.apuntes.filter((a) => a.revisar?.has(campo)));
const avisoRevisar = (nombres) => (nombres.length ? [`Dato por revisar en ${nombres.join(', ')}: no cuenta para este límite.`] : []);

// ---- datos --------------------------------------------------------------------------------
/** Los campos que se completan, en el orden de la máscara del envío (como Completar.NUMEROS en la app). */
const CALCULABLES = ['saturadas', 'fibra', 'azucares', 'sal', 'ala', 'epa', 'dha'];
export function preparar(crudo) {
  // los envíos de antes de 1.18 no traen grupo, procesado ni omega 3: se quedan sin clasificar, nunca en cero
  const alimentos = crudo.alimentos.map(([nombre, clave, ml, clase, grupo, nova, estimado, ala, epa, dha, aceptado, calculado, parte], indice) => ({
    indice, parte: parte ?? 1, aceptado: !!aceptado, estimados: CALCULABLES.filter((c, i) => (calculado ?? 0) & (1 << i)), nombre, clave, ml, clase, grupo: grupo ?? null, nova: nova ?? null, estimado: !!estimado, ala: ala ?? null, epa: epa ?? null, dha: dha ?? null,
  }));
  const apuntes = crudo.apuntes.map((a) => ({
    fecha: a[0], comida: a[1], alimento: alimentos[a[2]], cantidad: a[3],
    n: Object.fromEntries(CAMPOS.map((c, i) => [c, a[4 + i]])),
  }));
  for (const a of apuntes) {
    a.n.anadidos = anadidos(a.alimento.clase, a.n.azucares, a.alimento.parte);
    const por100 = Object.fromEntries(CAMPOS.map((c) => [c, a.n[c] === null || !a.cantidad ? null : Math.round((a.n[c] * 1e5) / a.cantidad) / 1000]));
    a.revisar = dudosos(revisar(por100, a.alimento.nombre, a.alimento.grupo, a.alimento.ml), a.alimento.aceptado);
  }
  return { ...crudo, apuntes };
}

/**
 * Los azúcares añadidos de un apunte (incluye miel, jarabes y zumos). La clase y, si es en parte, qué parte, las
 * decide la app con los ingredientes. Si no se sabe, `null` (nunca el azúcar total), salvo que casi no tenga, que es 0.
 * Igual que Azucares.anadidos en la app.
 */
export function anadidos(clase, azucares, parte = 1) {
  if (clase === PROPIO) return 0;
  if (azucares === null) return null;
  if (clase === LIBRE) return azucares;
  if (clase === PARTE) return azucares * parte;
  return azucares < 0.5 ? 0 : null;
}

/** Lo que se puede elegir para ordenar los alimentos; los mismos que «Ver por» en la app. */
export const NUTRIENTES = [['kcal', 'Calorías'], ['proteinas', 'Proteínas'], ['hidratos', 'Hidratos'], ['grasas', 'Grasas'],
  ['saturadas', 'Saturadas'], ['anadidos', 'Azúcares añadidos'], ['fibra', 'Fibra'], ['sal', 'Sal']];

export function metaDe(datos, dia) {
  const semana = diaSemana(dia);
  let elegido = null;
  for (const o of datos.objetivos) {
    if (o.dia === semana && o.desde <= dia && (!elegido || o.desde > elegido.desde)) elegido = o;
  }
  const meta = elegido || {};
  // lo que ese día se sumó por ejercicio sube el tope de calorías; los macros no cambian
  const sumado = gastoDe(datos, dia)?.sumado ?? 0;
  return sumado > 0 && meta.kcal > 0 ? { ...meta, kcal: meta.kcal + sumado, ejercicio: sumado } : meta;
}

/** El gasto en entrenos de un día: { kcal, sumado }. `null` si no se sabe: no es un cero. */
export function gastoDe(datos, dia) {
  const e = (datos.ejercicio ?? []).find((x) => x[0] === dia);
  return e ? { kcal: e[1], sumado: e[2] } : null;
}

// «3.598 por debajo». El mismo texto que Balance en domain/Ejercicio.kt.
const porDondeKcal = (d) => (d > 0 ? `${enteros(d)} por debajo` : d < 0 ? `${enteros(-d)} por encima` : 'En el objetivo');
// no cumplido: por encima del objetivo en más de un 5 %
const seExcede = (kcal, objetivo) => kcal > objetivo && !cumplido(kcal, objetivo);

function lado(comido, ejercicio, objetivo, dias) {
  const neto = Math.round(comido) - Math.round(ejercicio);
  const d = Math.round(objetivo) - neto;
  return { neto, diferencia: porDondeKcal(d), media: porDondeKcal(Math.round(d / dias)), pasa: seExcede(neto, Math.round(objetivo)) };
}

/**
 * El balance de los días terminados y anotados con objetivo, sin contar el ejercicio y contándolo, y día a día.
 * El objetivo va siempre sin lo que el ejercicio suba el tope: si no, se restaría dos veces.
 * Las mismas cuentas y textos que la app.
 */
export function balanceKcal(datos, r) {
  const fechas = [...r.porDia.keys()].filter((d) => d < r.hoy && r.meta(d).kcal > 0).sort();
  if (!fechas.length) return null;
  const porDia = fechas.map((fecha) => {
    const comido = r.kcalDe(fecha);
    const gasto = gastoDe(datos, fecha);
    const objetivo = r.meta(fecha).kcal - (r.meta(fecha).ejercicio ?? 0);
    const uno = { sin: lado(comido, 0, objetivo, 1), con: lado(comido, gasto?.kcal ?? 0, objetivo, 1) };
    return { fecha, comido, ejercicio: gasto ? gasto.kcal : null, neto: uno.con.neto, objetivo, pasa: uno.sin.pasa, pasaNeto: uno.con.pasa,
      texto: `Comido ${enteros(comido)} · ejercicio ${gasto ? enteros(gasto.kcal) : 'sin dato'} · neto ${enteros(uno.con.neto)} · objetivo ${enteros(objetivo)} kcal. Sin ejercicio, ${uno.sin.diferencia.toLowerCase()}; con ejercicio, ${uno.con.diferencia.toLowerCase()}.` };
  });
  const dias = porDia.length;
  const objetivo = suma(porDia, (d) => d.objetivo);
  const comidas = suma(porDia, (d) => d.comido);
  const conocidos = porDia.filter((d) => d.ejercicio !== null);
  const conDato = conocidos.length;
  const ejercicio = conDato ? suma(conocidos, (d) => d.ejercicio) : null;
  const sumado = suma(fechas, (d) => r.meta(d).ejercicio ?? 0);
  const diferencia = Math.round(objetivo) - Math.round(comidas);
  const titular = diferencia > 0 ? `${enteros(diferencia)} kcal por debajo` : diferencia < 0 ? `${enteros(-diferencia)} kcal por encima` : 'Justo en el objetivo';
  let conEjercicio = null;
  const e = ejercicio === null ? 0 : Math.round(ejercicio);
  if (e > 0) {
    const con = diferencia + e;
    const donde = con < 0 ? ' por encima' : diferencia < 0 ? ' por debajo' : '';
    conEjercicio = `${enteros(Math.abs(con))}${donde} si cuentas el ejercicio`;
  }
  const cuantos = dias === 1 ? '1 día terminado y anotado' : `${dias} días terminados y anotados`;
  const notaEjercicio = conDato === 0 ? 'Sin datos de ejercicio: cuenta como 0.'
    : conDato === dias ? (dias === 1 ? 'El día tiene dato de ejercicio.' : `Los ${dias} días tienen dato de ejercicio.`)
      : `Ejercicio con dato en ${conDato} de ${dias} días; el resto cuenta como 0.`;
  const notaTope = sumado > 0 ? 'El objetivo va sin lo que el ejercicio sube el tope, para no contarlo dos veces.' : null;
  return { dias, objetivo, comidas, ejercicio, sumado, conDato, titular, conEjercicio, cuantos, notaEjercicio, notaTope,
    sin: lado(comidas, 0, objetivo, dias), con: lado(comidas, ejercicio ?? 0, objetivo, dias), porDia };
}

const suma = (l, f) => l.reduce((s, x) => s + f(x), 0);
const agrupar = (l, clave) => {
  const m = new Map();
  for (const x of l) { const k = clave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
};
// El objetivo de calorías es un tope: se cumple hasta un 5 % por encima; por debajo, siempre. Como en la app.
export const cumplido = (kcal, objetivo) => Math.round(kcal) <= Math.round(objetivo) * 1.05 + 1e-9;
/** Los gramos de un macro quedan cerca de su objetivo: a un 10 %, por arriba o por abajo. */
export const macroDentro = (gramos, objetivo) => Math.abs(Math.round(gramos) - Math.round(objetivo)) <= Math.round(objetivo) * 0.1;

export function resumen(datos, desde, hasta, hoy, incluirHoy = false) {
  const deUnDia = desde === hasta;
  const enCurso = !deUnDia && desde <= hoy && hoy <= hasta;
  const apuntes = datos.apuntes.filter((a) => a.fecha >= desde && a.fecha <= hasta && (deUnDia || a.fecha < hoy || (incluirHoy && a.fecha === hoy)));
  const porDia = agrupar(apuntes, (a) => a.fecha);
  const dias = porDia.size;
  const meta = (d) => metaDe(datos, d);
  const kcalDe = (d) => (porDia.has(d) ? suma(porDia.get(d), (a) => a.n.kcal ?? 0) : null);
  const total = (campo) => {
    const conocidos = apuntes.map((a) => a.n[campo]).filter((v) => v !== null);
    return { valor: conocidos.length ? suma(conocidos, (v) => v) : null, sinDato: apuntes.length - conocidos.length, de: apuntes.length };
  };
  const repartir = (valor) => {
    const t = suma(apuntes, (a) => valor(a) ?? 0);
    if (t <= 0) return [];
    return [...agrupar(apuntes, (a) => a.alimento.clave).values()]
      .map((l) => { const v = suma(l, (a) => valor(a) ?? 0); return { nombre: l.at(-1).alimento.nombre, clave: l[0].alimento.clave, valor: v, pct: Math.round((v * 100) / t), apuntes: l }; })
      .filter((x) => x.valor > 0)
      .sort((a, b) => b.valor - a.valor);
  };
  return {
    desde, hasta, hoy, enCurso, apuntes, porDia, dias, kcalDe, meta, total, repartir,
    // lo que se lleva hoy, como la vista de día
    deHoy: enCurso ? resumen(datos, hoy, hoy, hoy) : null,
    // con lo de hoy dentro: para lo que solo suma cantidades
    conHoy() { return enCurso ? resumen(datos, desde, hasta, hoy, true) : this; },
    media: (campo) => { const v = total(campo).valor; return v === null ? null : v / dias; },
    objetivo: (campo) => {
      const fechas = dias ? [...porDia.keys()] : deUnDia ? [desde] : [];
      const v = fechas.map((d) => meta(d)[campo]).filter((x) => x !== null && x !== undefined);
      return v.length ? suma(v, (x) => x) / v.length : null;
    },
    cumplidos: () => {
      const l = [...porDia.keys()].filter((d) => meta(d).kcal > 0);
      return { dentro: l.filter((d) => cumplido(kcalDe(d), meta(d).kcal)).length, de: l.length };
    },
    aportaciones: (campo) => repartir((a) => a.n[campo]),
    sinDato: (campo) => new Set(apuntes.filter((a) => a.n[campo] === null).map((a) => a.alimento.clave)).size,
  };
}

/** «3 días anotados y hoy en curso». Los días son los terminados. */
export const recuento = (r) => `${r.dias} ${r.dias === 1 ? 'día anotado' : 'días anotados'}${r.enCurso ? ' y hoy en curso' : ''}`;

/**
 * De qué día a qué día va cada barra: por día en semana y mes, por semana de lunes a domingo en 3 meses (la primera
 * y la última, recortadas al periodo) y por mes en el año.
 */
export function limites(periodo, desde, hasta) {
  const l = [];
  for (let t = desde; t <= hasta;) {
    const sig = periodo === 'trimestre' ? masDias(t, 8 - diaSemana(t)) : periodo === 'anio' ? mover('mes', t, 1) : masDias(t, 1);
    const fin = masDias(sig, -1);
    l.push([t, fin > hasta ? hasta : fin]);
    t = sig;
  }
  return l;
}

/** Las barras de una gráfica, con los días anotados de cada una. */
export function tramos(r, periodo) {
  return limites(periodo, r.desde, r.hasta).map(([t, fin]) => {
    // hoy se ve en las barras de un día; a las de semanas o meses no suma
    const enCurso = r.enCurso && t === r.hoy && (periodo === 'semana' || periodo === 'mes');
    const origen = enCurso ? r.deHoy : r;
    return { t, enCurso, origen, dias: [...origen.porDia.keys()].filter((d) => d >= t && d <= fin) };
  });
}

export function reparto(hidratos, proteinas, grasas) {
  const t = 4 * hidratos + 4 * proteinas + 9 * grasas;
  if (t <= 0) return null;
  // suman 100: lo que falta al truncar va a los de mayor resto (en empate, por este orden)
  const exactos = [(hidratos * 400) / t, (proteinas * 400) / t, (grasas * 900) / t];
  const partes = exactos.map((x) => Math.floor(x + 1e-9));
  const orden = [0, 1, 2].sort((a, b) => (exactos[b] - partes[b]) - (exactos[a] - partes[a]) || a - b);
  for (let i = 0, faltan = 100 - partes[0] - partes[1] - partes[2]; i < faltan; i++) partes[orden[i]]++;
  return { hidratos: partes[0], proteinas: partes[1], grasas: partes[2] };
}

const MACROS_PCT = [['hidratos', 'Hidratos'], ['proteinas', 'Proteínas'], ['grasas', 'Grasas']];

/**
 * Qué parte de las calorías viene de cada macro, frente al reparto de los objetivos en gramos. Con las medias de la
 * vista en gramos. `pasa`: supera su objetivo en más de un 10 %. `null` sin nada que repartir. Como en la app.
 */
export function macrosEnPorcentaje(r) {
  const real = r.dias ? reparto(...MACROS_PCT.map(([c]) => r.media(c) ?? 0)) : null;
  if (!real) return null;
  const metas = MACROS_PCT.map(([c]) => r.objetivo(c) ?? 0);
  const meta = metas.every((m) => m > 0) ? reparto(...metas) : null;
  return MACROS_PCT.map(([campo, nombre]) => {
    const pct = real[campo];
    const objetivo = meta ? meta[campo] : null;
    const d = meta ? pct - objetivo : null;
    const texto = d === null ? 'sin objetivo' : d === 0 ? 'en el objetivo' : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'punto' : 'puntos'} por ${d > 0 ? 'encima' : 'debajo'}`;
    return { campo, nombre, pct, objetivo, texto, pasa: meta !== null && pct > objetivo * 1.1 + 1e-9 };
  });
}

// ---- saturadas y azúcares -----------------------------------------------------------------
function vigilar(r, kcalPorGramo, propio, valor) {
  if (r.dias === 0 || r.apuntes.every((a) => valor(a) === null)) return null;
  const total = suma(r.apuntes, (a) => valor(a) ?? 0);
  const kcal = suma(r.apuntes, (a) => a.n.kcal ?? 0);
  const maximoDe = (d, kcalDia) => (propio(r.meta(d)) > 0 ? propio(r.meta(d)) : (kcalDia * 0.1) / kcalPorGramo);
  const dias = [...r.porDia.keys()];
  const maximo = suma(dias, (d) => maximoDe(d, r.kcalDe(d))) / r.dias;
  if (maximo <= 0) return null;
  const porDia = new Map(dias.map((d) => [d, { valor: suma(r.porDia.get(d), (a) => valor(a) ?? 0), maximo: maximoDe(d, r.kcalDe(d)) }]));
  const principales = r.repartir(valor).slice(0, 3);
  const media = total / r.dias;
  let cambio = null;
  if (media > maximo) {
    const dos = principales.slice(0, 2);
    const menos = new Set(dos.flatMap((x) => x.apuntes));
    const nuevoMaximo = suma(dias, (d) => maximoDe(d, r.kcalDe(d) - suma(r.porDia.get(d).filter((a) => menos.has(a)), (a) => a.n.kcal ?? 0) / 2)) / r.dias;
    const nueva = (total - suma(dos, (x) => x.valor) / 2) / r.dias;
    cambio = { nombres: dos.map((x) => x.nombre), media: nueva, maximo: nuevoMaximo, basta: nueva <= nuevoMaximo };
  }
  return {
    media, maximo, porDia, principales, cambio, dias: r.dias, porEncima: media > maximo,
    pctKcal: kcal > 0 ? Math.round((total * kcalPorGramo * 100) / kcal) : 0,
    diasEncima: [...porDia.values()].filter((x) => x.valor > x.maximo).length,
  };
}

export const saturadas = (r) => vigilar(r, 9, (m) => m.saturadas, fiable('saturadas'));
export const libres = (r) => vigilar(r, 4, () => null, fiable('azucares', (a) => (a.alimento.clase === LIBRE ? a.n.azucares : 0)));
export const porClase = (r) =>
  [PROPIO, LIBRE, SIN, PARTE].map((c) => (r.dias === 0 ? 0 : suma(r.apuntes.filter((a) => a.alimento.clase === c), (a) => a.n.azucares ?? 0) / r.dias));

export const EXPLICA_GRASAS = 'Las insaturadas se calculan restando las saturadas al total de grasas. Pueden incluir una pequeña parte de trans, que las etiquetas no indican.';

/** «De dónde vienen» un macro. Las mismas cuentas y textos que `Desgloses.de` en la app. */
export function desglose(r, campo) {
  const gramos = (v) => `${v < 9.95 ? numero(v) : enteros(v)} g`;
  const grasas = campo === 'grasas';
  const partido = grasas || campo === 'hidratos';
  // lo que se limita y lo que no se sabe; en hidratos solo pueden ser dudosos sus azúcares
  const parte = (a, todo) => {
    if (grasas) return a.n.saturadas === null ? [0, todo] : [a.n.saturadas, 0];
    if (!partido) return [0, 0];
    return a.n.anadidos === null || a.n.anadidos === undefined ? [0, a.n.azucares ?? todo] : [a.n.anadidos, 0];
  };
  const total = suma(r.apuntes, (a) => a.n[campo] ?? 0);
  if (total <= 0) return null;
  const maximo = grasas ? saturadas(r)?.maximo ?? null : null;
  const partir = (l) => {
    const p = { fuerte: 0, suave: 0, neutro: 0 };
    for (const a of l) {
      const todo = a.n[campo] ?? 0;
      const [x, duda] = parte(a, todo);
      const f = Math.min(Math.max(x, 0), todo);
      const n = Math.min(Math.max(duda, 0), todo - f);
      p.fuerte += f;
      p.neutro += n;
      p.suave += todo - f - n;
    }
    return p;
  };
  const [uno, otro, falta] = grasas ? ['saturadas', 'insaturadas', 'saturadas'] : ['de azúcares añadidos', 'propios del alimento', 'añadidos'];
  const dicho = (p) => (p.fuerte + p.suave === 0 ? `${falta}: sin dato`
    : `${gramos(p.fuerte)} ${uno}, ${gramos(p.suave)} ${otro}${p.neutro >= 0.05 ? `, ${gramos(p.neutro)} sin dato` : ''}`);
  const filas = [...agrupar(r.apuntes, (a) => a.alimento.clave).values()].map((l) => {
    const suyos = suma(l, (a) => a.n[campo] ?? 0);
    const p = partir(l);
    const pct = Math.round((suyos * 100) / total);
    let muchas = null;
    if (maximo !== null && p.fuerte + p.suave > 0) {
      const dias = new Set(l.map((a) => a.fecha)).size;
      const media = suma(l, (a) => a.n.saturadas ?? 0) / dias;
      if (media >= maximo * 0.2 - 1e-9) {
        muchas = `Aporta ${gramos(media)}${dias > 1 ? ' cada día que lo tomas' : ''}, el ${Math.round((media * 100) / maximo)} % de tu límite diario de ${gramos(maximo)}.`;
      }
    }
    return {
      clave: l[0].alimento.clave, nombre: l.at(-1).alimento.nombre, gramos: suyos, pct, veces: l.length,
      fuerte: partido ? p.fuerte : 0, suave: partido ? p.suave : suyos, neutro: partido ? p.neutro : 0,
      cifra: `${gramos(suyos)}, ${pct} %`, detalle: partido ? dicho(p) : null, muchas,
    };
  }).filter((f) => f.gramos > 0).sort((a, b) => b.gramos - a.gramos);
  const nombre = grasas ? 'grasas' : partido ? 'hidratos' : 'proteínas';
  let cabecera = `${gramos(total)} de ${nombre}`;
  if (partido) {
    const p = partir(r.apuntes);
    cabecera += (p.fuerte + p.suave === 0 ? ', ' : ': ') + dicho(p);
  }
  return {
    cabecera, filas,
    leyenda: grasas ? ['Saturadas (a limitar)', 'Insaturadas (recomendables)'] : partido ? ['Azúcares añadidos (a limitar)', 'Propios del alimento'] : [],
    explica: grasas ? EXPLICA_GRASAS : null,
  };
}

/** Recta de la tendencia del peso, o null con pocos datos (menos de 3 registros o de 7 días). */
export function tendencia(pesos) {
  if (pesos.length < 3) return null;
  const x = pesos.map(([f]) => (fecha(f) - fecha(pesos[0][0])) / 86_400_000);
  const largo = Math.max(...x);
  if (largo < 7) return null;
  const mx = suma(x, (v) => v) / x.length;
  const my = suma(pesos, (p) => p[1]) / pesos.length;
  const pendiente = suma(x.map((v, i) => (v - mx) * (pesos[i][1] - my)), (v) => v) / suma(x, (v) => (v - mx) ** 2);
  const origen = my - pendiente * mx;
  return { porSemana: pendiente * 7, inicio: origen, fin: origen + pendiente * largo };
}

// ---- análisis: pirámide, lo que hay que limitar y lo que hay que asegurar --------------------
// Las mismas cuentas y los mismos textos que domain/Balance.kt; pruebas/calc.test.mjs los compara.

export const GRUPOS = [['HOR', 'Hortalizas'], ['FRU', 'Fruta'], ['CER', 'Cereales'], ['LEG', 'Legumbres'], ['PES', 'Pescado'], ['CAR', 'Carne'],
  ['HUE', 'Huevos'], ['LAC', 'Lácteos'], ['SEC', 'Frutos secos'], ['ACE', 'Aceite de oliva'], ['DUL', 'Dulces y procesados'],
  ['PAT', 'Patata y tubérculos'], ['OTR', 'Otros alimentos']];

const sinTildes = (t) => t.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

/** Gramos (o ml) de una ración: el punto medio de los tamaños del informe de la AESAN de 2022. */
export function gramosRacion(grupo, nombre, kcal100) {
  const n = sinTildes(nombre);
  const k = kcal100 ?? 0;
  if (grupo === 'HOR') return 175;
  if (grupo === 'FRU') return k >= 180 ? 30 : 160;
  if (grupo === 'CER') return /\b(pan|panes|biscotes?|tostadas?|colines|picos)\b/.test(n) ? 50 : k > 0 && k < 220 ? 180 : /cereales|muesli|avena|harina/.test(n) ? 50 : 70;
  if (grupo === 'LEG') return k >= 250 ? 55 : 150;
  if (grupo === 'PES') return 137.5;
  if (grupo === 'CAR') return 112.5;
  if (grupo === 'HUE') return 58;
  if (grupo === 'LAC') {
    if (/yogur|yoghourt|kefir|cuajada/.test(n)) return 125;
    if (/^leche\b|batido/.test(n)) return 225;
    if (/queso|requeson|mozzarella|parmesano|emmental|gouda|edam|cheddar|brie|camembert|feta|manchego/.test(n)) {
      return /fresco|batido|requeson|mozzarella|burgos|cottage|ricotta/.test(n) ? 105 : 50;
    }
    return 125;
  }
  if (grupo === 'SEC') return 25;
  if (grupo === 'ACE') return 10;
  if (grupo === 'DUL') return /refresco|cola|zumo|nectar|bebida|batido/.test(n) ? 200 : 40;
  if (grupo === 'PAT') return 175;
  return 100;
}

const medias = (v) => Math.round(v * 2) / 2;
const numero = (v) => (Math.round(v * 10) / 10).toLocaleString('es-ES', { maximumFractionDigits: 1, useGrouping: 'always' });
const enteros = (v) => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' });
const g = (v) => `${Math.abs(v) < 9.95 ? numero(v) : enteros(v)} g`;
/** El valor tal como se escribe: las restas y sumas se hacen con estos para que cuadren. */
const red = (v) => (Math.abs(v) < 9.95 ? Math.round(v * 10) / 10 : Math.round(v));
const solo = (v) => (Math.abs(v) < 9.95 ? numero(v) : enteros(v));
const resta = (a, b) => red(Math.max(0, red(a) - red(b)));
const mg = (v) => `${enteros(v * 1000)} mg`;
const raciones = (v) => `${numero(v)} ${v === 1 ? 'ración' : 'raciones'}`;
const faltanN = (v) => `${v === 1 ? 'falta' : 'faltan'} ${numero(v)}`;
/** La misma cuenta en toda la pantalla: los días terminados y, aparte, hoy si tiene algo. */
export function diasTexto(total, conHoy) {
  const n = conHoy ? total - 1 : total;
  if (conHoy) return n === 0 ? 'Solo hoy, en curso' : `${n} ${n === 1 ? 'día' : 'días'} y hoy, en curso`;
  return `${n} ${n === 1 ? 'día anotado' : 'días anotados'}`;
}
const cuentaDias = (r) => diasTexto(r.dias, r.enCurso && r.porDia.has(r.hoy));

/** «en diciembre», «del 21 al 27 de diciembre», «en 2026». */
export function enPeriodo(periodo, desde, hasta, hoy) {
  const anio = hasta.slice(0, 4) === hoy.slice(0, 4) ? '' : ` de ${hasta.slice(0, 4)}`;
  if (periodo === 'anio') return `en ${desde.slice(0, 4)}`;
  if (periodo === 'mes') return `en ${MESES[+desde.slice(5, 7) - 1]}${anio}`;
  if (periodo === 'trimestre') return `de ${MESES[+desde.slice(5, 7) - 1]} a ${MESES[+hasta.slice(5, 7) - 1]}${anio}`;
  const t = textoFechas(desde, hasta, hoy);
  return t[0].toLowerCase() + t.slice(1);
}

export const DIAS_COMPARAR = 7;
export const COBERTURA = 0.8;
export const KCAL_REFERENCIA = 2000;
const PARTE_ESTIMADA = 0.1;
const CASI = 0.85;
const ULTRA_MUCHO = 20;
/** Con este % de datos completos ya no se enseña el aviso. */
export const COMPLETOS_BASTA = 95;

const porAlimento = (apuntes, valor) => {
  const m = new Map();
  for (const a of apuntes) {
    const v = valor(a);
    if (v === null) continue;
    const x = m.get(a.alimento.clave) ?? { nombre: a.alimento.nombre, v: 0 };
    x.v += v;
    x.nombre = a.alimento.nombre;
    m.set(a.alimento.clave, x);
  }
  return [...m.values()].sort((a, b) => b.v - a.v || (sinTildes(a.nombre) < sinTildes(b.nombre) ? -1 : 1));
};
const nombresDe = (apuntes) => [...new Map(apuntes.map((a) => [a.alimento.clave, a.alimento.nombre])).values()].sort((a, b) => (sinTildes(a) < sinTildes(b) ? -1 : 1));

const racionesDe = (a) => a.cantidad / gramosRacion(a.alimento.grupo, a.alimento.nombre, a.n.kcal === null || !(a.cantidad > 0) ? null : (a.n.kcal * 100) / a.cantidad);

const NIVELES = [
  { id: 'DUL', nombre: 'Dulces y procesados', grupos: ['DUL'], nota: 'La AESAN no fija una cantidad: mejor cuanto menos.' },
  { id: 'CAR', nombre: 'Carne', grupos: ['CAR'], max: 3, nota: 'AESAN: como mucho 3 raciones por semana, mejor de ave o conejo y poca carne procesada. Una ración: 100-125 g.' },
  { id: 'PES', nombre: 'Pescado', grupos: ['PES'], min: 3, nota: 'AESAN: al menos 3 raciones por semana. Una ración: 125-150 g.' },
  { id: 'LEG', nombre: 'Legumbres', grupos: ['LEG'], min: 4, nota: 'AESAN: al menos 4 raciones por semana. Una ración: 50-60 g en seco, unos 150 g cocidas.' },
  { id: 'SEC', nombre: 'Aceite de oliva y frutos secos', grupos: ['SEC', 'ACE'], mide: ['SEC'], min: 3, nota: 'AESAN: al menos 3 raciones de frutos secos por semana (20-30 g) y aceite de oliva a diario (10 ml). El nivel se mide con los frutos secos.' },
  { id: 'LAC', nombre: 'Lácteos', grupos: ['LAC'], maxDia: 3, nota: 'AESAN: como mucho 3 raciones al día. Una ración: 200-250 ml de leche, 125 g de yogur, 40-60 g de queso curado.' },
  { id: 'CER', nombre: 'Cereales', grupos: ['CER'], dia: [3, 6], nota: 'AESAN: de 3 a 6 raciones al día. Una ración: 40-60 g de pan o 60-80 g de pasta o arroz en seco.' },
  { id: 'FV', nombre: 'Fruta y verdura', grupos: ['HOR', 'FRU'], nota: 'AESAN: al menos 3 raciones de hortalizas (150-200 g) y de 2 a 3 de fruta (120-200 g) al día.' },
];

function nivel(def, apuntes, dias) {
  const suyos = apuntes.filter((a) => def.grupos.includes(a.alimento.grupo));
  const total = (grupos) => suma(suyos.filter((a) => grupos.includes(a.alimento.grupo)), racionesDe);
  const detalle = def.grupos.flatMap((grupo) => porAlimento(suyos.filter((a) => a.alimento.grupo === grupo), racionesDe)
    .map((x) => ({ grupo, nombre: x.nombre, texto: medias(x.v) === 0 ? 'menos de media ración' : raciones(medias(x.v)), estimado: suyos.some((a) => a.alimento.nombre === x.nombre && a.alimento.estimado) })));
  const diario = def.id === 'FV' || def.id === 'CER' || def.id === 'LAC';
  const hay = total(def.mide ?? def.grupos);
  const base = { id: def.id, nombre: def.nombre, nota: def.nota, detalle };
  if (dias < DIAS_COMPARAR) return { ...base, estado: 'neutro', fraccion: 0, texto: `${raciones(medias(hay))} ${medias(hay) === 1 ? 'tomada' : 'tomadas'}` };
  if (def.id === 'DUL') {
    const v = medias(hay);
    return { ...base, estado: hay > 0 ? 'demas' : 'vacio', fraccion: hay > 0 ? 1 : 0, texto: hay > 0 ? `${v === 0 ? 'Menos de media ración' : raciones(v)}: mejor menos` : 'Ninguno: mejor así' };
  }
  const n = medias(diario ? hay / dias : hay);
  const dicho = `${raciones(n)}${diario ? ' al día' : ''}`;
  if (def.id === 'FV') {
    const hor = medias(total(['HOR']) / dias);
    const fru = medias(total(['FRU']) / dias);
    const sinV = Math.max(0, 3 - hor);
    const sinF = Math.max(0, 2 - fru);
    const texto = sinV + sinF === 0 ? 'objetivo cumplido' : sinF === 0 ? `${faltanN(sinV)} de verdura` : sinV === 0 ? `${faltanN(sinF)} de fruta` : faltanN(sinV + sinF);
    return {
      ...base, estado: sinV + sinF === 0 ? 'cumplido' : 'falta', fraccion: (Math.min(hor, 3) + Math.min(fru, 2)) / 5, texto: `${dicho}: ${texto}`,
      partes: [`Verdura: ${raciones(hor)} al día, al menos 3${sinV ? `: ${faltanN(sinV)}` : ''}`, `Fruta: ${raciones(fru)} al día, de 2 a 3${sinF ? `: ${faltanN(sinF)}` : ''}`],
    };
  }
  if (def.dia) {
    const [min, max] = def.dia;
    if (n < min) return { ...base, estado: 'falta', fraccion: n / min, texto: `${dicho}: ${faltanN(min - n)}` };
    if (n > max) return { ...base, estado: 'demas', fraccion: 1, texto: `${dicho}: ${numero(n - max)} de más` };
    return { ...base, estado: 'cumplido', fraccion: 1, texto: `${dicho}: objetivo cumplido` };
  }
  const limite = def.maxDia ?? (def.max ? medias((def.max * dias) / 7) : null);
  if (limite !== null) {
    if (n > limite) return { ...base, estado: 'demas', fraccion: 1, texto: `${dicho}: ${numero(n - limite)} de más` };
    return { ...base, estado: 'cumplido', fraccion: 1, texto: `${dicho}: dentro del máximo${diario ? '' : ` de ${numero(limite)}`}`, limite };
  }
  const minimo = medias((def.min * dias) / 7);
  if (n < minimo) return { ...base, estado: 'falta', fraccion: n / minimo, texto: `${dicho}: ${faltanN(minimo - n)}`, limite: minimo };
  return { ...base, estado: 'cumplido', fraccion: 1, texto: `${dicho}: objetivo cumplido`, limite: minimo };
}


function huevos(apuntes, dias) {
  const n = medias(suma(apuntes.filter((a) => a.alimento.grupo === 'HUE'), racionesDe));
  const dicho = `Huevos: ${numero(n)}`;
  if (dias < DIAS_COMPARAR) return `${dicho} ${n === 1 ? 'tomado' : 'tomados'}.`;
  const max = medias((4 * dias) / 7);
  return `${dicho}. Máximo recomendado en ese tiempo: ${numero(max)}. ${n > max ? `${numero(n - max)} de más.` : 'Dentro del máximo.'}`;
}

function ultraprocesados(apuntes) {
  const kcal = (l) => suma(l, (a) => a.n.kcal ?? 0);
  const total = kcal(apuntes);
  if (total <= 0) return { frases: ['No hay calorías anotadas con las que calcularlo.'], principales: [], sinClasificar: [], estado: 'sin', corto: 'Sin calorías anotadas', etiqueta: 'Sin comparar', fraccion: null };
  const ultra = apuntes.filter((a) => a.alimento.nova === 4);
  const sin = apuntes.filter((a) => a.alimento.nova === null);
  const pct = Math.round((kcal(ultra) * 100) / total);
  const pctSin = Math.round((kcal(sin) * 100) / total);
  const frases = pctSin > 20
    ? [`El ${pctSin} % de tus calorías no está clasificado, así que este dato es incompleto.`, `Al menos el ${pct} % de tus calorías viene de ultraprocesados.`]
    : [`El ${pct} % de tus calorías viene de ultraprocesados.`, ...(pctSin > 0 ? [`Sin clasificar: el ${pctSin} % de las calorías.`] : [])];
  const mucho = pct >= ULTRA_MUCHO;
  const falta = !mucho && pctSin > 20;
  return {
    frases,
    principales: porAlimento(ultra, (a) => a.n.kcal).slice(0, 5).map((x) => ({ nombre: x.nombre, texto: `${enteros(x.v)} kcal · ${Math.round((x.v * 100) / total)} %` })),
    sinClasificar: nombresDe(sin),
    estado: mucho ? 'encima' : falta ? 'sin' : 'bien',
    corto: falta ? faltaDato(sin) : `${pctSin >= 10 ? '≈ ' : ''}${pct} % de tus calorías`,
    etiqueta: mucho ? 'Mejor menos' : falta ? 'Sin comparar' : 'Poco',
    fraccion: pct / 100,
  };
}

/** «Falta el dato de…»: el que más calorías pone y cuántos más. */
function faltaDato(sin) {
  const orden = porAlimento(sin, (a) => a.n.kcal ?? 0);
  if (!orden.length) return 'Faltan datos';
  const otros = orden.length - 1;
  return `Falta el dato de ${orden[0].nombre}${otros ? ` y ${otros} más` : ''}`;
}

/** Cuántos de los ocho datos de un apunte se conocen. */
const conocidos = (a) => [a.n.fibra, a.n.sal, a.n.azucares, a.n.saturadas, a.alimento.epa ?? a.alimento.dha, a.alimento.ala, a.alimento.grupo, a.alimento.nova]
  .filter((v) => v !== null && v !== undefined && v !== '').length;
const DATOS = 8;

const sinDatoTexto = (n) => (n === 1 ? 'A 1 alimento le falta este dato: puede ser más.' : `A ${n} alimentos les falta este dato: puede ser más.`);

/** La base de una tarjeta: lo sumado, qué alimentos pesan más y cuáles no tienen el dato. */
function medir(apuntes, campos, valor, formato, conResto = false) {
  const con = apuntes.filter((a) => valor(a) !== null);
  const total = suma(con, valor);
  const suyos = porAlimento(con, valor).filter((x) => x.v > 0);
  const linea = (nombre, v, aprox) => ({ nombre, texto: `${aprox ? '≈ ' : ''}${formato(v)}${total > 0 ? ` · ${Math.round((v * 100) / total)} %` : ''}` });
  const principales = suyos.slice(0, 5).map((x) => linea(x.nombre, x.v, con.some((a) => a.alimento.nombre === x.nombre && campos.some((c) => a.alimento.estimados?.includes(c)))));
  // los que no caben en la lista van juntos, para que sume lo mismo que la tarjeta
  const mas = suyos.length - principales.length;
  if (conResto && mas > 0) principales.push(linea(mas === 1 ? '1 alimento más' : `${mas} alimentos más`, Math.max(0, red(red(total) - suma(suyos.slice(0, 5), (x) => red(x.v))))));
  const kcal = suma(apuntes, (a) => a.n.kcal ?? 0);
  const cobertura = kcal > 0 ? suma(con, (a) => a.n.kcal ?? 0) / kcal : apuntes.length ? con.length / apuntes.length : 0;
  return {
    total, hay: con.length > 0, suficiente: con.length > 0 && cobertura >= COBERTURA - 1e-9,
    sinDato: nombresDe(apuntes.filter((a) => valor(a) === null)),
    principales,
    falta: faltaDato(apuntes.filter((a) => valor(a) === null)),
    aprox: total > 0 && suma(con.filter((a) => campos.some((c) => a.alimento.estimados?.includes(c))), valor) >= total * PARTE_ESTIMADA,
  };
}

const porDias = (r, valor, limiteDe) => [...r.porDia.keys()].sort().map((d) => ({ fecha: d, valor: suma(r.porDia.get(d), (a) => valor(a) ?? 0), limite: limiteDe(d) }));

/** Un nutriente que se limita. */
function limitar(r, id, nombre, valorDe, limiteDe, campo = id) {
  const dudas = porRevisar(r, campo);
  const valor = fiable(campo, valorDe);
  const m = medir(r.apuntes.filter((a) => !a.revisar?.has(campo)), [id], valor, g, true);
  const limite = suma([...r.porDia.keys()], limiteDe);
  const ap = m.aprox ? '≈ ' : '';
  const base = { id, nombre, principales: m.principales, sinDato: m.sinDato, porDia: porDias(r, valor, limiteDe), avisos: avisoRevisar(dudas), fraccion: null };
  if (!m.hay) return { ...base, estado: 'sin', lineas: [dudas.length ? 'Dato por revisar.' : 'Ningún alimento tiene este dato.', `${cuentaDias(r)} · Sin comparar`], corto: dudas.length ? 'Dato por revisar' : m.falta, etiqueta: 'Sin comparar' };
  const encima = red(m.total) > red(limite);
  // pasarse se sabe aunque falten datos; quedarse dentro, no
  if (!encima && !m.suficiente) return { ...base, estado: 'sin', lineas: [`${ap}${g(m.total)} de ${g(limite)}`, `${cuentaDias(r)} · Faltan datos`, `${m.falta}: puede ser más.`], corto: `${ap}${solo(m.total)} de ${g(limite)}`, etiqueta: 'Faltan datos' };
  const etiqueta = encima ? `Te pasas ${g(resta(m.total, limite))}` : 'Dentro del límite';
  return {
    ...base, estado: encima ? 'encima' : 'bien', fraccion: limite > 0 ? m.total / limite : null,
    lineas: [`${ap}${g(m.total)} de ${g(limite)}`, `${cuentaDias(r)} · ${etiqueta}`], avisos: [...(m.sinDato.length ? [sinDatoTexto(m.sinDato.length)] : []), ...avisoRevisar(dudas)],
    corto: `${ap}${solo(m.total)} de ${g(limite)}`, etiqueta,
  };
}

function azucares(r, limiteDe) {
  const dudas = porRevisar(r, 'azucares');
  const valor = fiable('azucares', (a) => a.n.anadidos);
  const fiables = r.apuntes.filter((a) => !a.revisar?.has('azucares'));
  const todos = medir(fiables, ['azucares'], (a) => a.n.azucares, g);
  const anad = medir(fiables, ['azucares'], valor, g, true);
  const limite = suma([...r.porDia.keys()], limiteDe);
  const ap = anad.aprox ? '≈ ' : '';
  const base = { id: 'azucares', nombre: 'Azúcares añadidos', principales: anad.principales, sinDato: anad.sinDato, porDia: porDias(r, valor, limiteDe), avisos: avisoRevisar(dudas), fraccion: null };
  if (!todos.hay) return { ...base, estado: 'sin', lineas: ['Ningún alimento tiene el dato de azúcares.', `${cuentaDias(r)} · Sin comparar`], corto: todos.falta, etiqueta: 'Sin comparar' };
  // el resto de azúcares no tiene límite; de ellos, los que no se sabe si son añadidos
  const otros = resta(todos.total, anad.total);
  const sinSaber = red(suma(fiables.filter((a) => valor(a) === null), (a) => a.n.azucares ?? 0));
  const resto = [...(otros >= 0.5 ? [`El resto de azúcares: ${g(otros)}, sin límite`] : []), ...(sinSaber >= 0.5 ? [`De ellos, ${g(sinSaber)} sin saber si son añadidos`] : [])];
  const encima = red(anad.total) > red(limite);
  const avisos = [...(anad.sinDato.length ? [sinDatoTexto(anad.sinDato.length)] : []), ...avisoRevisar(dudas)];
  if (!encima && !anad.suficiente) return { ...base, estado: 'sin', lineas: [`${ap}${g(anad.total)} de ${g(limite)}`, `${cuentaDias(r)} · Faltan datos`, `${anad.falta}: puede ser más.`, ...resto], corto: `${ap}${solo(anad.total)} de ${g(limite)}`, etiqueta: 'Faltan datos' };
  const etiqueta = encima ? `Te pasas ${g(resta(anad.total, limite))}` : 'Dentro del límite';
  return { ...base, estado: encima ? 'encima' : 'bien', fraccion: limite > 0 ? anad.total / limite : null, lineas: [`${ap}${g(anad.total)} de ${g(limite)}`, `${cuentaDias(r)} · ${etiqueta}`, ...resto], avisos, corto: `${ap}${solo(anad.total)} de ${g(limite)}`, etiqueta };
}

/** Un nutriente que se asegura. */
function asegurar(r, id, nombre, campos, valor, minimoDe, formato, enMg, palabra) {
  const m = medir(r.apuntes, campos, valor, formato);
  const minimo = suma([...r.porDia.keys()], minimoDe);
  const ap = m.aprox ? '≈ ' : '';
  const base = { id, nombre, principales: m.principales, sinDato: m.sinDato, porDia: porDias(r, valor, minimoDe), avisos: [], fraccion: null };
  const visto = (v) => (enMg ? Math.round(v * 1000) / 1000 : red(v));
  const llega = visto(m.total) >= visto(minimo);
  // llegar al mínimo se sabe aunque falten datos; que falte, no
  if (!llega && !m.suficiente) return { ...base, estado: 'sin', lineas: [`${m.falta}.`, m.hay ? `Registrado: ${ap}${formato(m.total)}.` : 'No hay nada registrado con este dato.', cuentaDias(r)], corto: m.falta, etiqueta: 'Sin comparar' };
  const resto = visto(Math.max(0, visto(minimo) - visto(m.total)));
  return {
    ...base, estado: llega ? 'bien' : 'falta', fraccion: minimo > 0 ? m.total / minimo : null,
    lineas: [`${ap}${formato(m.total)}`, llega ? `Objetivo cumplido: ${palabra} de ${formato(minimo)}` : `Te faltan ${formato(resto)} de ${palabra} de ${formato(minimo)}`, cuentaDias(r)],
    avisos: m.sinDato.length ? [m.sinDato.length === 1 ? '1 alimento sin este dato.' : `${m.sinDato.length} alimentos sin este dato.`] : [],
    corto: ap + (enMg ? `${enteros(m.total * 1000)} de ${mg(minimo)}` : `${solo(m.total)} de ${g(minimo)}`),
    etiqueta: llega ? 'Cumplido' : m.total >= minimo * CASI ? 'Casi' : `Faltan ${formato(resto)}`,
  };
}

/** Todo lo de Análisis, con lo de hoy dentro. [r] es el resumen del periodo. */
export function balance(resumenDelPeriodo, periodo) {
  const r = resumenDelPeriodo.conHoy();
  const dias = r.dias;
  // los límites que salen de las calorías usan el objetivo sin el ejercicio
  const kcalMeta = (d) => (r.meta(d).kcal > 0 ? r.meta(d).kcal - (r.meta(d).ejercicio ?? 0) : KCAL_REFERENCIA);
  const propio = (campo, si) => (d) => (r.meta(d)[campo] > 0 ? r.meta(d)[campo] : si(d));
  const omegaPescado = (a) => (a.alimento.epa === null && a.alimento.dha === null ? null : (((a.alimento.epa ?? 0) + (a.alimento.dha ?? 0)) * a.cantidad) / 100);
  const omegaVegetal = (a) => (a.alimento.ala === null ? null : (a.alimento.ala * a.cantidad) / 100);
  const avisos = [];
  if ([...r.porDia.keys()].some((d) => !(r.meta(d).kcal > 0))) avisos.push(`Los días sin objetivo de calorías se comparan con ${enteros(KCAL_REFERENCIA)} kcal.`);
  const cuando = enPeriodo(periodo, r.desde, r.hasta, r.hoy);
  const sinGrupo = r.apuntes.filter((a) => !a.alimento.grupo);
  const kcalTotal = suma(r.apuntes, (a) => a.n.kcal ?? 0);
  const completos = kcalTotal <= 0 ? 100 : Math.floor((suma(r.apuntes, (a) => ((a.n.kcal ?? 0) * conocidos(a)) / DATOS) * 100) / kcalTotal + 1e-9);
  return {
    completos, porCompletar: nombresDe(r.apuntes.filter((a) => conocidos(a) < DATOS)).length,
    dias, cuando, avisos,
    subtitulo: `Comparada con lo que recomienda la AESAN. ${cuentaDias(r)}.`,
    espera: dias < DIAS_COMPARAR ? `La comparación empieza con ${DIAS_COMPARAR} días anotados.` : null,
    niveles: NIVELES.map((def) => nivel(def, r.apuntes, dias)),
    huevos: huevos(r.apuntes, dias),
    sinClasificar: nombresDe(sinGrupo),
    ultra: ultraprocesados(r.apuntes),
    limitar: [
      azucares(r, (d) => (kcalMeta(d) * 0.1) / 4),
      limitar(r, 'saturadas', 'Grasas saturadas', (a) => a.n.saturadas, propio('saturadas', (d) => (kcalMeta(d) * 0.1) / 9)),
      limitar(r, 'sal', 'Sal', (a) => a.n.sal, propio('sal', () => 5)),
    ],
    asegurar: [
      asegurar(r, 'fibra', 'Fibra', ['fibra'], (a) => a.n.fibra, propio('fibra', () => 25), g, false, 'tu mínimo'),
      asegurar(r, 'omega_pescado', 'Omega 3 de pescado', ['epa', 'dha'], omegaPescado, () => 0.25, mg, true, 'la referencia'),
      asegurar(r, 'omega_vegetal', 'Omega 3 vegetal', ['ala'], omegaVegetal, (d) => (kcalMeta(d) * 0.005) / 9, g, false, 'la referencia'),
    ],
  };
}

// ---- correcciones desde la PWA ------------------------------------------------------------

/** Lo que se puede corregir de un alimento: texto, cantidades por 100, ración y clasificación. */
export const CORREGIBLES = ['nombre', 'marca', 'porMl', 'racion', ...CAMPOS, 'grupo', 'nova', 'completar'];

/** Por qué no vale un cambio, o null. */
export function problemaCambios(cambios) {
  if (!cambios || typeof cambios !== 'object' || Array.isArray(cambios)) return 'sin cambios';
  const claves = Object.keys(cambios);
  if (!claves.length) return 'sin cambios';
  for (const k of claves) {
    const v = cambios[k];
    if (!CORREGIBLES.includes(k)) return `no se puede cambiar: ${k}`;
    if (k === 'completar' ? v !== 'aceptar' && v !== 'nose'
      : k === 'nombre' ? typeof v !== 'string' || !v.trim() || v.length > 120
      : k === 'porMl' ? typeof v !== 'boolean'
        : k === 'marca' ? v !== null && (typeof v !== 'string' || v.length > 60)
          : k === 'grupo' ? v !== null && (typeof v !== 'string' || v.length > 30)
            : k === 'nova' ? v !== null && ![1, 2, 3, 4].includes(v)
              : v !== null && !(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100000)) return `valor no válido: ${k}`;
  }
  return null;
}

/** El valor de un campo en la ficha que manda el móvil. */
export const valorDeFicha = (f, k) => (CAMPOS.includes(k) ? f.n[CAMPOS.indexOf(k)] : f[k]) ?? null;

export const normaliza = (t) => t.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().trim();

/** «Aceptar» o «No lo sé» desde la web, puesto por encima como lo hará el móvil al recibirlo. */
function responder(f, v, alimentos, apuntes) {
  const propuesta = f.c?.propuesta;
  if (!propuesta) return;
  f.c = { ...f.c, propuesta: {}, foto: false };
  if (v !== 'aceptar') return;
  const OMEGA = ['ala', 'epa', 'dha'];
  for (const [k, { v: valor }] of Object.entries(propuesta)) {
    const j = CAMPOS.indexOf(k);
    const o = OMEGA.indexOf(k);
    if (j >= 0) f.n[j] ??= valor; else if (k === 'grupo' || k === 'nova') f[k] ??= valor;
    for (const i of f.en) {
      const a = alimentos[i];
      if (!a || a.length <= 4) continue;
      if (k === 'grupo') a[4] ??= valor;
      else if (k === 'nova') a[5] ??= valor;
      else if (o >= 0) a[7 + o] ??= valor;
      if (j >= 0) for (const x of apuntes) if (x[2] === i && x[4 + j] === null) x[4 + j] = (valor * x[3]) / 100;
    }
  }
}

/**
 * El envío con las correcciones que el móvil aún no ha devuelto puestas por encima, en orden. El nombre y los
 * valores de lo ya anotado solo cambian si se pidió; el grupo y el ultraprocesado son del alimento y valen siempre.
 */
export function conCorrecciones(crudo, correcciones) {
  const poner = correcciones.filter((c) => c.superpuesta).sort((a, b) => a.id - b.id);
  if (!crudo?.fichas || !poner.length) return crudo;
  const alimentos = crudo.alimentos.map((a) => [...a]);
  const apuntes = crudo.apuntes.map((a) => [...a]);
  const fichas = crudo.fichas.map((f) => ({ ...f, n: [...f.n] }));
  for (const c of poner) {
    const f = fichas.find((x) => x.ref === c.ficha);
    if (!f) continue;
    for (const [k, v] of Object.entries(c.cambios)) {
      if (k === 'completar') { responder(f, v, alimentos, apuntes); continue; }
      if (CAMPOS.includes(k)) f.n[CAMPOS.indexOf(k)] = v; else f[k] = v;
    }
    for (const i of f.en) {
      const a = alimentos[i];
      if (!a) continue;
      if (a.length > 4) {
        if ('grupo' in c.cambios) { a[4] = c.cambios.grupo; a[6] = 0; }
        if ('nova' in c.cambios) a[5] = c.cambios.nova;
      }
      if (!c.apuntes) continue;
      if ('nombre' in c.cambios) { a[0] = c.cambios.nombre; a[1] = normaliza(c.cambios.nombre); }
      if ('porMl' in c.cambios) a[2] = c.cambios.porMl;
      for (const x of apuntes) {
        if (x[2] !== i) continue;
        CAMPOS.forEach((k, j) => {
          if (k in c.cambios) x[4 + j] = c.cambios[k] === null ? null : (c.cambios[k] * x[3]) / 100;
        });
      }
    }
  }
  return { ...crudo, alimentos, apuntes, fichas };
}
