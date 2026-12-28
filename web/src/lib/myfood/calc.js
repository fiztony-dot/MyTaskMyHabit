// COPIA GENERADA por scripts/sync-myfood.mjs desde el proyecto MyFood. No editar aquí.
// Las mismas cuentas que la app (domain/Estadisticas.kt, Analisis.kt y Aportaciones.kt).
// pruebas/calc.test.mjs compara los resultados de las dos con los mismos datos.
export const CAMPOS = ['kcal', 'grasas', 'saturadas', 'hidratos', 'azucares', 'fibra', 'proteinas', 'sal'];
export const LIBRE = 1, PROPIO = 0, SIN = 2;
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

// ---- datos --------------------------------------------------------------------------------
export function preparar(crudo) {
  const alimentos = crudo.alimentos.map(([nombre, clave, ml, clase]) => ({ nombre, clave, ml, clase }));
  const apuntes = crudo.apuntes.map((a) => ({
    fecha: a[0], comida: a[1], alimento: alimentos[a[2]], cantidad: a[3],
    n: Object.fromEntries(CAMPOS.map((c, i) => [c, a[4 + i]])),
  }));
  for (const a of apuntes) a.n.anadidos = anadidos(a.alimento.clase, a.n.azucares);
  return { ...crudo, apuntes };
}

/**
 * Los azúcares añadidos de un apunte (incluye miel, siropes y zumos): es una estimación por el tipo de
 * alimento. Lo propio del alimento no suma; sin clasificar y con azúcar no se sabe (salvo que casi no tenga).
 * Igual que Azucares.anadidos en la app.
 */
export function anadidos(clase, azucares) {
  if (clase === PROPIO) return 0;
  if (azucares === null) return null;
  return clase === LIBRE || azucares < 0.5 ? azucares : null;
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
  return elegido || {};
}

const suma = (l, f) => l.reduce((s, x) => s + f(x), 0);
const agrupar = (l, clave) => {
  const m = new Map();
  for (const x of l) { const k = clave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
};
export const cumplido = (kcal, objetivo) => Math.abs(Math.round(kcal) - Math.round(objetivo)) <= Math.round(objetivo) * 0.1;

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
  return t <= 0 ? null : { hidratos: Math.round((hidratos * 400) / t), proteinas: Math.round((proteinas * 400) / t), grasas: Math.round((grasas * 900) / t) };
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

export const saturadas = (r) => vigilar(r, 9, (m) => m.saturadas, (a) => a.n.saturadas);
export const libres = (r) => vigilar(r, 4, () => null, (a) => (a.alimento.clase === LIBRE ? a.n.azucares : 0));
export const porClase = (r) =>
  [PROPIO, LIBRE, SIN].map((c) => (r.dias === 0 ? 0 : suma(r.apuntes.filter((a) => a.alimento.clase === c), (a) => a.n.azucares ?? 0) / r.dias));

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
