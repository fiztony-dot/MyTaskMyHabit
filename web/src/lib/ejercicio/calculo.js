// Agregaciones del panel de Ejercicio (docs/EJERCICIO_HEALTH_CONNECT.md, sección 15). Funciones puras sobre
// las sesiones tal como llegan de la API. [fecha] es la fecha local: nunca se convierten zonas horarias.
// Un valor ausente es null y se queda en null: no suma como 0 ni se muestra como 0.

import { inicioRango } from '../habitos/calculo.js'
import { MINIMO_DIAS, UMBRAL_TENDENCIA, ventanasTendencia } from '../habitos/estadisticas.js'
import { diasEntre, finMes, inicioMes, lunes, maxF, rango, sumarDias, sumarMeses } from '../habitos/fechas.js'

const TIPOS = {
  0: 'Entrenamiento libre', 8: 'Bicicleta', 9: 'Bicicleta estática', 37: 'Senderismo', 56: 'Carrera',
  70: 'Fuerza', 73: 'Aguas abiertas', 74: 'Natación en piscina', 79: 'Caminata', 81: 'Halterofilia',
}
const TRAMO_NADO = 62
const TRAMOS_PARADA = [39, 44]

export const nombreTipo = (tipo) => TIPOS[tipo] ?? `Tipo ${tipo}`
/** La etiqueta manual si la hay y, si no, el nombre del tipo. */
export const nombreActividad = (s) => s.etiqueta?.trim() || nombreTipo(s.tipo)
export const esNatacion = (s) => s.tipo === 73 || s.tipo === 74

export const ordenarSesiones = (sesiones) =>
  [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio))

/** El primer día con algún dato: antes de él no hay inactividad, no hay nada. */
export function primeraFecha(sesiones, fcReposo = []) {
  return [...sesiones, ...fcReposo].reduce((min, x) => (min == null || x.fecha < min ? x.fecha : min), null)
}

/** El tramo que se mira: el rango elegido, sin salirse por detrás del primer dato. */
export function ventana(clave, hoy, primera) {
  if (clave === 'todo') return { desde: primera ?? hoy, hasta: hoy }
  return { desde: maxF(inicioRango(clave, hoy, []), primera ?? hoy), hasta: hoy }
}

export const enRango = (sesiones, desde, hasta) => sesiones.filter((s) => s.fecha >= desde && s.fecha <= hasta)

const suma = (lista, campo) => {
  const valores = lista.map((s) => s[campo]).filter((v) => v != null)
  return valores.length ? valores.reduce((t, v) => t + v, 0) : null
}

/** Pulso medio de varias sesiones, pesando cada una por su duración. */
function pulsoMedio(lista) {
  const con = lista.filter((s) => s.fcMedia != null && s.duracionSeg > 0)
  const tiempo = con.reduce((t, s) => t + s.duracionSeg, 0)
  return tiempo ? Math.round(con.reduce((t, s) => t + s.fcMedia * s.duracionSeg, 0) / tiempo) : null
}

export function totales(lista) {
  const duracionSeg = lista.reduce((t, s) => t + (s.duracionSeg ?? 0), 0)
  const conDistancia = lista.filter((s) => s.distanciaM != null).length
  const distanciaM = suma(lista, 'distanciaM')
  return {
    sesiones: lista.length,
    duracionSeg,
    mediaSeg: lista.length ? duracionSeg / lista.length : null,
    distanciaM,
    mediaDistanciaM: conDistancia ? distanciaM / conDistancia : null,
    kcal: suma(lista, 'kcalActivas'),
    fcMedia: pulsoMedio(lista),
  }
}

// ── Semanas y meses ─────────────────────────────────────────────────────────

const limites = {
  semana: (f) => ({ inicio: lunes(f), fin: sumarDias(lunes(f), 6) }),
  mes: (f) => ({ inicio: inicioMes(f), fin: finMes(f) }),
}

/**
 * Todas las semanas (lunes a domingo) o meses que tocan [desde, hoy], también los vacíos.
 * [enCurso]: aún no ha terminado. [parcial]: empieza antes de la ventana. Solo los [entero] (terminados
 * y completos) entran en medias, mejor, peor y rachas.
 */
export function periodos(sesiones, tipo, desde, hoy) {
  const lista = []
  const dentro = enRango(sesiones, desde, hoy)
  for (let p = limites[tipo](desde); p.inicio <= hoy; p = limites[tipo](sumarDias(p.fin, 1))) {
    const suyas = enRango(dentro, p.inicio, p.fin)
    const enCurso = p.fin >= hoy
    const parcial = p.inicio < desde
    lista.push({ ...p, enCurso, parcial, entero: !enCurso && !parcial, lista: suyas, ...totales(suyas) })
  }
  return lista
}

/**
 * Más y menos minutos entre las semanas enteras; en un empate, por número de sesiones. La peor es la que
 * tiene alguna sesión: una semana vacía no cuenta, y sin ninguna con sesión es null.
 */
export function mejorPeor(semanas) {
  const enteras = semanas.filter((s) => s.entero)
  if (enteras.length === 0) return { mejor: null, peor: null }
  const orden = (a, b) => a.duracionSeg - b.duracionSeg || a.sesiones - b.sesiones
  return {
    mejor: enteras.reduce((m, s) => (orden(s, m) > 0 ? s : m)),
    peor: enteras.filter((s) => s.sesiones > 0).reduce((m, s) => (m == null || orden(s, m) < 0 ? s : m), null),
  }
}

/** Semanas seguidas con alguna sesión. La semana en curso suma si ya tiene una, y si no, no rompe. */
export function rachaSemanas(semanas) {
  let actual = 0
  let mejor = 0
  for (const s of semanas) {
    if (!s.entero && !(s.enCurso && s.sesiones > 0)) continue
    actual = s.sesiones > 0 ? actual + 1 : 0
    mejor = Math.max(mejor, actual)
  }
  return { actual, mejor }
}

// ── Actividades ─────────────────────────────────────────────────────────────

/** La serie de color que junta a las actividades sin color propio: va siempre la última. */
export const OTRAS = 'Otras'

/** Reparto por actividad (o por lo que diga [de]), de más a menos tiempo y «Otras» al final. [pct]: parte del tiempo total. */
export function porActividad(lista, de = nombreActividad) {
  const grupos = new Map()
  for (const s of lista) {
    const nombre = de(s)
    if (!grupos.has(nombre)) grupos.set(nombre, [])
    grupos.get(nombre).push(s)
  }
  const tiempo = totales(lista).duracionSeg
  return [...grupos]
    .map(([actividad, suyas]) => {
      const t = totales(suyas)
      return { actividad, ...t, pct: tiempo ? t.duracionSeg / tiempo : null }
    })
    .sort((a, b) => (a.actividad === OTRAS) - (b.actividad === OTRAS)
      || b.duracionSeg - a.duracionSeg || a.actividad.localeCompare(b.actividad, 'es'))
}

/** Los nombres de todas las actividades, de la más repetida a la menos: el orden en que reciben color. */
export function actividadesPorUso(sesiones) {
  const cuenta = new Map()
  for (const s of sesiones) cuenta.set(nombreActividad(s), (cuenta.get(nombreActividad(s)) ?? 0) + 1)
  return [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([nombre]) => nombre)
}

/** Las [cuantas] más recientes, de la última a la primera, y cuántas quedan sin mostrar. */
export function recientes(lista, cuantas) {
  return { visibles: [...lista].reverse().slice(0, cuantas), restantes: Math.max(lista.length - cuantas, 0) }
}

// ── Comparativas ────────────────────────────────────────────────────────────

const tramo = (sesiones, desde, hasta) => {
  const dias = diasEntre(desde, hasta) + 1
  return { desde, hasta, dias, ...totales(enRango(sesiones, desde, hasta)) }
}

/**
 * El rango elegido, sin hoy, frente a los mismos días justo antes. null con «Todo»; { disponible: false }
 * si el periodo anterior empieza antes del primer dato.
 */
export function comparativaAnterior(sesiones, clave, hoy, primera) {
  if (clave === 'todo' || primera == null) return null
  const desde = inicioRango(clave, hoy, [])
  const hasta = sumarDias(hoy, -1)
  const previo = sumarDias(desde, -(diasEntre(desde, hasta) + 1))
  if (previo < primera) return { disponible: false }
  return { disponible: true, actual: tramo(sesiones, desde, hasta), anterior: tramo(sesiones, previo, sumarDias(desde, -1)) }
}

/** Esta semana frente a la anterior, con días terminados y hasta el mismo día en las dos. */
export function comparativaSemana(sesiones, hoy, primera) {
  const inicio = lunes(hoy)
  const hasta = sumarDias(hoy, -1)
  if (hasta < inicio || primera == null || sumarDias(inicio, -7) < primera) return null
  return {
    actual: tramo(sesiones, inicio, hasta),
    anterior: tramo(sesiones, sumarDias(inicio, -7), sumarDias(hasta, -7)),
  }
}

/** Cambio relativo: cuenta a partir de UMBRAL_TENDENCIA por ciento. */
export function cambio(ahora, antes) {
  if (ahora == null || antes == null) return { ahora, antes, sentido: 'sinDatos', pct: null }
  if (antes === 0) return { ahora, antes, sentido: ahora > 0 ? 'sube' : 'igual', pct: null }
  const pct = Math.round(((ahora - antes) / antes) * 100)
  const sentido = pct >= UMBRAL_TENDENCIA ? 'sube' : pct <= -UMBRAL_TENDENCIA ? 'baja' : 'igual'
  return { ahora, antes, sentido, pct }
}

// Las dos ventanas, recortadas al primer dato; null si a alguna le faltan días
function ventanas(hoy, primera) {
  if (primera == null) return null
  const { reciente, anterior } = ventanasTendencia(hoy)
  const recortadas = [reciente, anterior].map(([a, b]) => [maxF(a, primera), b])
  return recortadas.every(([a, b]) => diasEntre(a, b) + 1 >= MINIMO_DIAS) ? recortadas : null
}

/** Últimos 30 días frente a los 90 anteriores, por semana. No depende del rango. */
export function tendencia(sesiones, hoy, primera) {
  const v = ventanas(hoy, primera)
  if (!v) return null
  const [ahora, antes] = v.map(([a, b]) => tramo(sesiones, a, b))
  const porSemana = (t, valor) => (valor == null ? null : valor / (t.dias / 7))
  const de = (campo) => cambio(porSemana(ahora, ahora[campo]), porSemana(antes, antes[campo]))
  return { ahora, antes, sesiones: de('sesiones'), duracionSeg: de('duracionSeg'), distanciaM: de('distanciaM') }
}

export function tendenciaReposo(fcReposo, hoy, primera) {
  const v = ventanas(hoy, primera)
  if (!v) return null
  const [ahora, antes] = v.map(([a, b]) => {
    const valores = enRango(fcReposo, a, b).map((x) => x.bpm).filter((n) => n != null)
    return valores.length ? valores.reduce((t, n) => t + n, 0) / valores.length : null
  })
  return ahora == null && antes == null ? null : cambio(ahora, antes)
}

/** Pulso en reposo medio de todas las semanas que tocan [desde, hoy]; bpm null en las que no hay dato. */
export function reposoPorSemana(fcReposo, desde, hoy) {
  const dentro = enRango(fcReposo, desde, hoy).filter((x) => x.bpm != null)
  return periodos([], 'semana', desde, hoy).map(({ inicio, fin, enCurso }) => {
    const lista = enRango(dentro, inicio, fin).map((x) => x.bpm)
    return { inicio, bpm: lista.length ? Math.round(lista.reduce((t, n) => t + n, 0) / lista.length) : null, dias: lista.length, enCurso }
  })
}

// ── Mapa de calor ───────────────────────────────────────────────────────────

// Cortes de cada nivel de color: minutos al día o sesiones al día
export const NIVELES = { minutos: [30, 60, 90], sesiones: [2, 3, 4] }

export function nivel(valor, medida) {
  if (!valor) return 0
  return 1 + NIVELES[medida].filter((corte) => valor >= corte).length
}

/** Un día por celda durante 12 meses. */
export function mapaCalor(sesiones, hoy, primera) {
  const porDia = new Map()
  for (const s of sesiones) {
    if (!porDia.has(s.fecha)) porDia.set(s.fecha, [])
    porDia.get(s.fecha).push(s)
  }
  return rango(sumarDias(sumarMeses(hoy, -12), +hoy.slice(8)), hoy).map((fecha) => {
    const lista = porDia.get(fecha) ?? []
    return {
      fecha,
      sesiones: lista.length,
      minutos: Math.round(totales(lista).duracionSeg / 60),
      actividades: lista.map(nombreActividad),
      sinDatos: primera == null || fecha < primera,
      enCurso: fecha === hoy,
    }
  })
}

// ── Natación ────────────────────────────────────────────────────────────────

/** Segundos por cada 100 m, sobre el tiempo sin pausas. null sin distancia o sin tiempo activo. */
export const ritmoPor100 = (activoSeg, distanciaM) =>
  (activoSeg > 0 && distanciaM > 0 ? (activoSeg * 100) / distanciaM : null)

export function natacion(s) {
  const origen = Date.parse(s.inicio)
  const segmentos = (s.segmentos ?? []).map((g) => ({
    desdeSeg: (Date.parse(g.inicio) - origen) / 1000,
    seg: (Date.parse(g.fin) - Date.parse(g.inicio)) / 1000,
    clase: g.tipo === TRAMO_NADO ? 'nado' : TRAMOS_PARADA.includes(g.tipo) ? 'parada' : 'otro',
  }))
  const hay = segmentos.length > 0
  return {
    metros: s.distanciaM,
    activoSeg: s.activoSeg,
    pausaSeg: s.activoSeg == null || s.duracionSeg == null ? null : Math.max(s.duracionSeg - s.activoSeg, 0),
    ritmo: ritmoPor100(s.activoSeg, s.distanciaM),
    tramos: hay ? segmentos.filter((g) => g.clase === 'nado').length : null,
    descansos: hay ? segmentos.filter((g) => g.clase === 'parada').length : null,
    segmentos,
  }
}

/** Ritmo medio de varias sesiones: solo con las que tienen distancia y tiempo activo. */
export function ritmoMedio(sesiones) {
  const con = sesiones.filter((s) => ritmoPor100(s.activoSeg, s.distanciaM) != null)
  return ritmoPor100(suma(con, 'activoSeg'), suma(con, 'distanciaM'))
}

