// Lo que pintan «Resumen», «Hábitos» y «Por hábito». No hay ninguna fórmula de cumplimiento nueva: el %
// de un hábito es el de [analizar] (d.pct), y los de un tramo, semana o mes salen de los mismos periodos
// cerrados (periodosCerrados + porcentaje / evolucion). Aquí solo se eligen tramos y se agrupa.

import {
  enTantoPorCiento, estaPausada, evolucion, finHistorico, inicioRango, periodoActual, periodosCerrados, porcentaje, porcentajeGeneral,
  estadoDia } from './calculo.js'
import { porCategoria } from './estadisticas.js'
import { diasEntre, formatear, inicioMes, lunes, maxF, rango as dias, sumarDias, sumarMeses } from './fechas.js'
import { historialDeHabito, sumaRegistrada, tareasDeHabito, tipoDeHabito, valoresDiarios } from './porHabito.js'
import { numero } from './textos.js'

/** Histórico que hay que descargar además del rango: el tramo anterior y los meses del año en curso. */
export const DIAS_DESCARGA = 366
/** A partir de cuántos puntos se considera que un hábito sube o baja. */
export const UMBRAL = 5

// Los colores van por el nombre de la categoría
const COLORES = { aprendizaje: 'var(--rd-cat-aprendizaje)', salud: 'var(--rd-cat-salud)', bienestar: 'var(--rd-cat-bienestar)', ejercicio: 'var(--rd-cat-ejercicio)' }
export const colorDe = (nombre) => COLORES[String(nombre ?? '').trim().toLowerCase()] ?? 'var(--rd-cat-otra)'

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const mesDe = (f) => MESES[Number(f.slice(5, 7)) - 1]
const corta = (f) => formatear(f, { day: 'numeric', month: 'short' })

export const primerDiaDe = (datos, hoy) => datos.reduce((m, d) => (d.habito.fecha_inicio < m ? d.habito.fecha_inicio : m), hoy)

// ── Variación: un único cálculo para todas las pantallas ─────────────────────

export const COMPARA = {
  '30d': { tramo: 'Últimos 30 días', anterior: 'los 30 anteriores', frase: 'últimos 30 días frente a los 30 anteriores' },
  '90d': { tramo: 'Últimos 90 días', anterior: 'los 90 anteriores', frase: 'últimos 90 días frente a los 90 anteriores' },
  '12m': { tramo: 'Últimos 6 meses', anterior: 'los 6 anteriores', frase: 'últimos 6 meses frente a los 6 anteriores' },
  todo: { tramo: 'Última mitad del histórico', anterior: 'la mitad anterior', frase: 'última mitad del histórico frente a la mitad anterior' },
}

/** Los dos tramos [desde, hasta] que se comparan en cada rango. */
export function tramos(clave, hoy, primero) {
  const hasta = (inicioActual, inicioAnterior) => ({ actual: [inicioActual, hoy], anterior: [inicioAnterior, sumarDias(inicioActual, -1)] })
  if (clave === '30d') return hasta(sumarDias(hoy, -29), sumarDias(hoy, -59))
  if (clave === '90d') return hasta(sumarDias(hoy, -89), sumarDias(hoy, -179))
  if (clave === '12m') {
    const haceMeses = (n) => sumarDias(sumarMeses(hoy, -n), Number(hoy.slice(8)))
    return hasta(haceMeses(6), haceMeses(12))
  }
  const mitad = Math.floor((diasEntre(primero, hoy) + 1) / 2)
  return hasta(sumarDias(hoy, 1 - mitad), sumarDias(hoy, 1 - 2 * mitad))
}

/** Cumplimiento (0 a 1) de los periodos que terminan dentro del tramo; null si no hay ninguno. */
export function pctTramo(d, [desde, hasta]) {
  if (desde > hasta) return null
  const periodos = periodosCerrados(d, desde).filter((p) => p.fin >= desde && p.fin <= hasta)
  return periodos.length ? porcentaje(d.habito, periodos) : null
}

const puntosEntre = (a, b) => (a == null || b == null ? null : enTantoPorCiento(a) - enTantoPorCiento(b))

/** {actual, anterior, puntos} de un hábito. En pausa no entra. */
export function variacion(d, t) {
  if (d.habito.pausado) return { actual: null, anterior: null, puntos: null }
  const actual = pctTramo(d, t.actual)
  const anterior = pctTramo(d, t.anterior)
  return { actual, anterior, puntos: puntosEntre(actual, anterior) }
}

/** La de un grupo: media de los que tienen los dos tramos. */
export function variacionGrupo(lista) {
  const con = lista.filter((v) => v.puntos != null)
  if (con.length === 0) return { actual: null, anterior: null, puntos: null }
  const media = (campo) => con.reduce((t, v) => t + v[campo], 0) / con.length
  const actual = media('actual')
  const anterior = media('anterior')
  return { actual, anterior, puntos: puntosEntre(actual, anterior) }
}

export const tanto = (fraccion) => (fraccion == null ? '—' : `${enTantoPorCiento(fraccion)} %`)
export const signo = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
export const flecha = (n) => (n == null ? '—' : n === 0 ? '= 0' : `${n > 0 ? '▲' : '▼'} ${signo(n)}`)
export const sentido = (n) => (n == null || n === 0 ? '' : n > 0 ? 'sube' : 'baja')

export function textoRango(clave, desde, hoy) {
  const fechas = `del ${formatear(desde)} al ${formatear(hoy)}`
  const base = {
    '30d': 'Últimos 30 días (4 semanas completas)', '90d': 'Últimos 90 días (13 semanas completas)',
    '12m': `Últimos 12 meses (${fechas})`, todo: `Todo el histórico (${fechas})`,
  }[clave]
  return `${base} · cumplimiento de periodos cerrados`
}

export function textoObjetivo(v) {
  const cada = { DIARIA: 'al día', SEMANAL: 'a la semana', MENSUAL: 'al mes' }[v.frecuencia]
  if (v.tipo_objetivo === 'LIMITE_MAXIMO') return `Máximo ${numero(v.limite_maximo ?? 0)} ${v.unidad ?? ''} ${cada}`
  if (v.tipo_objetivo === 'CUANTITATIVO') return `${numero(v.objetivo_valor ?? v.veces_por_dia)} ${v.unidad ?? ''} ${cada}`
  if (v.objetivo_porcentaje_dias != null && v.frecuencia !== 'DIARIA') return `${v.objetivo_porcentaje_dias} % de los días, ${cada}`
  return `${v.veces_por_dia} ${v.veces_por_dia === 1 ? 'vez' : 'veces'} ${cada}`
}

/** El objetivo de una tarjeta, en una frase que no se confunda con un resultado. */
export function fraseObjetivo(v) {
  const cada = { DIARIA: 'al día', SEMANAL: 'a la semana', MENSUAL: 'al mes' }[v.frecuencia]
  if (v.tipo_objetivo === 'LIMITE_MAXIMO') return `Máximo: ${[numero(v.limite_maximo ?? 0), v.unidad].filter(Boolean).join(' ')} ${cada}`
  if (v.tipo_objetivo !== 'CUANTITATIVO' && v.objetivo_porcentaje_dias != null && v.frecuencia !== 'DIARIA') {
    return `Objetivo: ${v.objetivo_porcentaje_dias} % de los días de cada ${v.frecuencia === 'MENSUAL' ? 'mes' : 'semana'}`
  }
  if (v.tipo_objetivo !== 'CUANTITATIVO' && v.frecuencia === 'MENSUAL') {
    return `Objetivo: ${v.veces_por_dia} ${v.veces_por_dia === 1 ? 'día' : 'días'} al mes`
  }
  return `Objetivo: ${textoObjetivo(v)}`
}

const dia = (f) => formatear(f, { day: 'numeric', month: 'short' })

/** La de la tarjeta, que solo tiene una línea estrecha: «Pausa programada: 10 ene». */
export const notaPausaProgramada = (pausa) => (pausa ? `Pausa programada: ${dia(pausa.fecha_inicio)}` : null)

/** «Pausa programada desde el 10 ene», o null. */
export function textoPausaProgramada(pausa) {
  if (!pausa) return null
  return `Pausa programada desde el ${dia(pausa.fecha_inicio)}${pausa.fecha_fin ? ` hasta el ${dia(pausa.fecha_fin)}` : ''}`
}

// ── Listas de hábitos y categorías ──────────────────────────────────────────

/** Un elemento por hábito, con su % (el de siempre) y su variación; activos primero y de mayor a menor; sin cifra, al final. */
export function fichas(datos, categorias, clave, hoy, tareas = []) {
  const t = tramos(clave, hoy, primerDiaDe(datos, hoy))
  return datos.map((d) => {
    const c = categorias.find((x) => x.id === d.habito.categoria_id)
    const n = tareas.filter((x) => x.habito_id === d.habito.id).length
    return {
      d, id: d.habito.id, nombre: d.habito.nombre, categoriaId: c?.id ?? null, categoria: c?.nombre ?? 'Sin categoría',
      color: colorDe(c?.nombre), pausado: !!d.habito.pausado, sinDatos: d.pct == null,
      avisoPausa: textoPausaProgramada(d.programada), notaPausa: notaPausaProgramada(d.programada),
      pct: d.pct,
      objetivo: `${textoObjetivo(d.habito)}${n ? `, ${n} ${n === 1 ? 'tarea' : 'tareas'}` : ''}`,
      frase: `${fraseObjetivo(d.habito)}${n ? ` · ${n} ${n === 1 ? 'tarea' : 'tareas'}` : ''}`,
      variacion: variacion(d, t),
    }
  }).sort((a, b) => a.sinDatos - b.sinDatos || a.pausado - b.pausado || (b.pct ?? -1) - (a.pct ?? -1) || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Las categorías con hábitos, con su % ponderado, su variación y los meses del año en curso. */
export function resumenCategorias(datos, lista, categorias, desde, hoy) {
  const enero = `${hoy.slice(0, 4)}-01-01`
  const delAnio = datos.map((d) => ({ ...d, periodos: periodosCerrados(d, enero) }))
  const meses = new Map(porCategoria(delAnio, categorias, enero, hoy).map((c) => [c.id, c.meses]))
  return porCategoria(datos, categorias, desde, hoy).map((c) => {
    const suyas = lista.filter((f) => f.categoriaId === c.id)
    const porMes = new Map((meses.get(c.id) ?? []).map((m) => [Number(m.inicio.slice(5, 7)), m.valor]))
    return {
      id: c.id, nombre: c.nombre, color: colorDe(c.nombre), n: suyas.length, pct: c.pct, fichas: suyas,
      variacion: variacionGrupo(suyas.map((f) => f.variacion)),
      meses: MESES.map((l, i) => ({ l, valor: porMes.get(i + 1) ?? null })),
    }
  })
}

/**
 * El % general ponderado de un tramo: el mismo cálculo de [porcentajeGeneral], con los periodos que
 * terminan dentro. Con el tramo igual al rango da la cifra del KPI. null si no hay ningún periodo.
 */
export function generalTramo(datos, [desde, hasta], hoy) {
  if (desde > hasta) return null
  const referencia = hasta >= hoy ? hoy : sumarDias(hasta, 1)
  const lista = datos
    .filter((d) => d.habito.fecha_inicio <= finHistorico(d.habito.frecuencia, referencia))
    .map((d) => {
      const periodos = periodosCerrados(d, desde).filter((p) => p.fin >= desde && p.fin <= hasta)
      return { habito: d.habito, dias: d.dias, pct: periodos.length ? porcentaje(d.habito, periodos) : null }
    })
  return porcentajeGeneral(lista, hoy)
}

export function cambioGeneral(datos, clave, hoy) {
  const t = tramos(clave, hoy, primerDiaDe(datos, hoy))
  const actual = generalTramo(datos, t.actual, hoy)
  const anterior = generalTramo(datos, t.anterior, hoy)
  return { actual, anterior, puntos: puntosEntre(actual, anterior) }
}

export function kpis(datos, lista, hoy, clave) {
  const activas = lista.filter((f) => !f.pausado)
  const suben = activas.filter((f) => f.variacion.puntos >= UMBRAL).sort((a, b) => b.variacion.puntos - a.variacion.puntos)
  const bajan = activas.filter((f) => f.variacion.puntos != null && f.variacion.puntos <= -UMBRAL).sort((a, b) => a.variacion.puntos - b.variacion.puntos)
  return {
    // El mismo % general de siempre (ponderado, como el del móvil)
    general: datos.length ? porcentajeGeneral(datos, hoy) : null,
    activos: activas.length, enPausa: lista.length - activas.length, total: lista.length,
    suben, bajan, cambio: cambioGeneral(datos, clave, hoy),
  }
}

// ── Barras ───────────────────────────────────────────────────────────────────

export const conActividad = (r) => !!r && (!!r.completado || r.valor_progreso > 0 || r.valor_decimal > 0)

const semanasCerradas = (desde, hoy) => {
  const lista = []
  for (let s = lunes(desde); s < lunes(hoy); s = sumarDias(s, 7)) lista.push(s)
  return lista
}
const ultimasSemanas = (n, hoy) => semanasCerradas(sumarDias(lunes(hoy), -7 * n), hoy)

/** Proporción de días con actividad de una semana, sin contar pausas ni días anteriores al alta. */
function proporcionActiva(d, semana) {
  const validos = dias(semana, sumarDias(semana, 6)).filter((f) => f >= d.habito.fecha_inicio && f <= d.hoy && !estaPausada(d.pausas, f))
  return validos.length ? validos.filter((f) => conActividad(d.registros.get(f))).length / validos.length : null
}

/** Por semana o mes, la media de lo que cuenta cada periodo, sin recortar lo que pasa del 100 %. */
function mediasReales(periodos, unidad) {
  const grupos = new Map()
  for (const p of periodos) {
    const clave = inicioUnidad(unidad, p.inicio)
    const g = grupos.get(clave) ?? { total: 0, n: 0 }
    grupos.set(clave, { total: g.total + p.pct, n: g.n + 1 })
  }
  return new Map([...grupos].map(([clave, g]) => [clave, g.total / g.n]))
}

/**
 * Escala de una gráfica de cumplimiento: de 50 a 100 %. Si algo pasa del 100 %, de 0 al mayor con un
 * margen, para que ninguna barra se corte ni engañe frente a las demás.
 */
export function escalaBarras(valores) {
  const mayor = Math.max(0, ...valores.filter((v) => v != null))
  return mayor > 1 + 1e-9 ? { suelo: 0, techo: mayor * 1.08, excede: true } : { suelo: 0.5, techo: 1, excede: false }
}

/**
 * En los objetivos mensuales, qué parte de los días pide el objetivo (0 a 1): donde va la línea de las
 * barras semanales, que miden días con actividad.
 */
export const parteObjetivo = (v) => Math.min(1, v.objetivo_porcentaje_dias != null
  ? v.objetivo_porcentaje_dias / 100 : v.veces_por_dia / 30)

export const alturaBarra = (v, { suelo, techo }, alto) => Math.max(3, Math.round(Math.max(0, (v - suelo) / (techo - suelo)) * alto))

/**
 * La mini-gráfica de una tarjeta: el mismo número de barras para todos los hábitos del rango.
 * [{dia, estado: 'si'|'no'|'rayado'}] en 30 días; [{clave, valor|null}] en el resto.
 */
export function barrasTarjeta(d, clave, hoy, primero) {
  if (clave === '30d') {
    return dias(sumarDias(hoy, -27), hoy).map((f) => ({
      clave: f,
      estado: f < d.habito.fecha_inicio || estaPausada(d.pausas, f) ? 'vacio'
        : conActividad(d.registros.get(f)) ? 'si' : f === hoy ? 'curso' : 'no',
    }))
  }
  if (clave === '12m') {
    const meses = Array.from({ length: 12 }, (_, i) => sumarMeses(inicioMes(hoy), i - 11))
    const valores = mediasReales(periodosCerrados(d, meses[0]), 'mes')
    return meses.map((m) => ({
      clave: m, valor: valores.get(m) ?? null,
      curso: !valores.has(m) && m === inicioMes(hoy) && !d.habito.pausado,
    }))
  }
  const semanas = clave === '90d' ? ultimasSemanas(13, hoy) : semanasCerradas(primero, hoy)
  if (semanas.length === 0) return []
  if (d.habito.frecuencia === 'MENSUAL') return semanas.map((s) => ({ clave: s, valor: proporcionActiva(d, s) }))
  const valores = mediasReales(periodosCerrados(d, semanas[0]), 'semana')
  return semanas.map((s) => ({ clave: s, valor: valores.get(s) ?? null }))
}

// ── Máximo al mes: lo consumido frente al límite ─────────────────────────────

export const esMaximoMensual = (habito) => habito.tipo_objetivo === 'LIMITE_MAXIMO' && habito.frecuencia === 'MENSUAL'
/**
 * Un elemento por mes, el último el que está en curso: {clave, consumido, limite, superado, enCurso}.
 * consumido null: antes del alta o mes entero en pausa. El límite es el que usa el cálculo de ese mes.
 */
export function mesesDeMaximo(d, clave, hoy) {
  const actual = inicioMes(hoy)
  const alta = inicioMes(d.habito.fecha_inicio)
  // A 30 días, el mes en curso y el anterior; a 90 días y 12 meses, desde el mes en que empieza el
  // rango, que son los que cuenta el %; en «Todo», desde el alta
  const primero = clave === '30d' ? sumarMeses(actual, -1)
    : clave === 'todo' ? alta : inicioMes(inicioRango(clave, hoy, []))
  const cerrados = new Map(periodosCerrados(d, maxF(primero, d.habito.fecha_inicio)).map((p) => [inicioMes(p.inicio), p]))
  const meses = []
  for (let m = primero; m <= actual; m = sumarMeses(m, 1)) {
    const enCurso = m === actual
    let p = enCurso ? null : cerrados.get(m)
    if (enCurso && d.habito.fecha_inicio <= hoy) {
      p = periodoActual(d)
      if (d.habito.pausado && !p.progreso) p = null
    }
    meses.push(p
      ? { clave: m, consumido: p.progreso, limite: p.objetivo, superado: p.progreso > p.objetivo + 1e-4, enCurso }
      : { clave: m, consumido: null, limite: null, superado: false, enCurso })
  }
  return meses
}

/** Meses cerrados con dato: cuántos quedaron dentro del límite y el consumo más bajo y más alto. */
export function resumenMaximo(meses) {
  const cerrados = meses.filter((m) => !m.enCurso && m.consumido != null)
  const consumos = cerrados.map((m) => m.consumido)
  return {
    cerrados: cerrados.length,
    dentro: cerrados.filter((m) => !m.superado).length,
    mejor: consumos.length ? Math.min(...consumos) : null,
    peor: consumos.length ? Math.max(...consumos) : null,
  }
}

// ── Detalle: tareas, valores diarios y cantidades ────────────────────────────

/** Los mismos cálculos que el detalle anterior (porHabito.js). Cada parte es null si no aplica. */
export function datosDetalle(d, clave, desde, hoy, tareas, registrosTareas) {
  const porTarea = tareasDeHabito(d, tareas, registrosTareas, desde)
  const valores = valoresDiarios(d, desde)
  let cantidades = null
  if (tipoDeHabito(d.habito) === 'cantidad') {
    const unidad = clave === '30d' || clave === '90d' ? 'semana' : 'mes'
    const inicio = maxF(desde, d.habito.fecha_inicio)
    const periodos = []
    for (let c = inicioUnidad(unidad, inicio); c <= hoy;) {
      const siguiente = unidad === 'mes' ? sumarMeses(c, 1) : sumarDias(c, 7)
      const ultimo = sumarDias(siguiente, -1)
      periodos.push({ clave: c, total: sumaRegistrada(d, maxF(c, inicio), ultimo > hoy ? hoy : ultimo), parcial: c < inicio || ultimo > hoy })
      c = siguiente
    }
    cantidades = { unidad, periodos, total: sumaRegistrada(d, desde, hoy) }
  }
  const tareasVarias = porTarea.length > 1 ? porTarea : null
  return tareasVarias || valores || cantidades ? { tareas: tareasVarias, valores, cantidades } : null
}

export function rotulosBarras(clave, barras) {
  if (barras.length === 0) return ['', '']
  if (clave === '30d') return ['hace 28 días', 'hoy']
  if (clave === '90d') return ['hace 13 sem.', 'última sem.']
  const [a, b] = [barras[0].clave, barras.at(-1).clave]
  return [`${mesDe(a)} ${a.slice(0, 4)}`, `${mesDe(b)} ${b.slice(0, 4)}`]
}

export const NOTA_BARRAS = {
  '30d': 'Cifra: cumplimiento de los periodos cerrados. Barras: una por día (color = con actividad, gris = sin ella).',
  '90d': 'Cifra: cumplimiento de los periodos cerrados. Barras: una por semana.',
  '12m': 'Cifra: cumplimiento de los periodos cerrados. Barras: una por mes.',
  todo: 'Cifra: cumplimiento de los periodos cerrados. Barras: una por semana.',
}

// ── Por hábito ───────────────────────────────────────────────────────────────

const unidadDe = (habito) => (habito.frecuencia === 'MENSUAL' ? 'mes' : 'semana')
const inicioUnidad = (unidad, f) => (unidad === 'mes' ? inicioMes(f) : lunes(f))
const CUANTAS = { semana: { '30d': 4, '90d': 13, '12m': 52 }, mes: { '30d': 2, '90d': 4, '12m': 12 } }

/** Semanas (o meses) cerrados del rango desde el alta, con su valor y si se cumplieron. */
export function periodosDelRango(d, clave, hoy) {
  const unidad = unidadDe(d.habito)
  const alta = inicioUnidad(unidad, d.habito.fecha_inicio)
  const actual = inicioUnidad(unidad, hoy)
  const n = CUANTAS[unidad][clave]
  const atras = n == null ? alta : unidad === 'mes' ? sumarMeses(actual, -n) : sumarDias(actual, -7 * n)
  const claves = []
  for (let c = maxF(alta, atras); c < actual; c = unidad === 'mes' ? sumarMeses(c, 1) : sumarDias(c, 7)) claves.push(c)
  if (claves.length === 0) return []
  const grupos = porUnidad(d, unidad, claves[0])
  const reales = mediasReales(periodosCerrados(d, claves[0]), unidad)
  return claves.map((c) => ({
    clave: c, valor: grupos.get(c)?.valor ?? null, real: reales.get(c) ?? null, cumplido: grupos.get(c)?.cumplido ?? false,
  }))
}

function porUnidad(d, unidad, desde) {
  const periodos = periodosCerrados(d, desde)
  const grupos = new Map(evolucion(periodos, unidad, Infinity).map((g) => [g.inicio, { valor: g.valor, cumplido: true }]))
  for (const p of periodos) {
    const g = grupos.get(inicioUnidad(unidad, p.inicio))
    if (g && !p.cumplido) g.cumplido = false
  }
  return grupos
}

export function detalle(d, clave, hoy) {
  const unidad = unidadDe(d.habito)
  const periodos = periodosDelRango(d, clave, hoy)
  const valores = periodos.map((p) => p.valor).filter((v) => v != null)
  const desde = periodos[0]?.clave ?? inicioUnidad(unidad, hoy)
  const pausas = historialDeHabito(d, hoy).pausas
  const suelo = valores.length && Math.min(...valores) >= 0.5 && !periodos.some((p) => p.real > 1 + 1e-9) ? 0.5 : 0
  return {
    unidad, periodos, suelo,
    cumplidos: periodos.filter((p) => p.valor != null && p.cumplido).length,
    evaluados: valores.length,
    mejor: valores.length ? Math.max(...valores) : null,
    peor: valores.length ? Math.min(...valores) : null,
    diasActivos: dias(maxF(desde, d.habito.fecha_inicio), hoy).filter((f) => conActividad(d.registros.get(f))).length,
    pausas: { veces: pausas.length, dias: pausas.reduce((t, p) => t + p.dias, 0) },
    calor: mapaDeCalor(d, unidad, desde, hoy),
    recuento: recuentoDias(d, desde),
    leyenda: leyendaDias(d.habito),
  }
}

/** Semanas completas de lunes a domingo; cada día dice cómo acabó su semana (o su mes). */
export function mapaDeCalor(d, unidad, desde, hoy) {
  const inicio = lunes(desde)
  const fin = sumarDias(lunes(hoy), 6)
  const grupos = porUnidad(d, unidad, inicio)
  const actual = inicioUnidad(unidad, hoy)
  const celdas = dias(inicio, fin).map((fecha) => {
    const u = inicioUnidad(unidad, fecha)
    let estado
    if (fecha > hoy || fecha < d.habito.fecha_inicio) estado = 'fuera'
    else if (estaPausada(d.pausas, fecha)) estado = 'pausa'
    else if (!conActividad(d.registros.get(fecha))) estado = 'sin'
    else if (u === actual) estado = 'curso'
    else estado = grupos.get(u)?.cumplido ? 'cumplida' : 'no'
    return { fecha, estado, ...celdaDia(d, fecha, hoy) }
  })
  const semanas = celdas.length / 7
  // El nombre del mes va en la semana en que empieza, dejando sitio al anterior
  const meses = []
  let ultima = -99
  for (let i = 0; i < semanas; i++) {
    const f = sumarDias(inicio, 7 * i + 6)
    const nuevo = i === 0 || mesDe(f) !== mesDe(sumarDias(f, -7))
    if (!nuevo) continue
    // La primera columna cede su rótulo si el mes siguiente empieza enseguida
    if (i - ultima < 3 && ultima === 0) meses.pop()
    else if (i - ultima < 3) continue
    meses.push({ semana: i, texto: mesDe(f) })
    ultima = i
  }
  return { celdas, semanas, meses }
}

// ── Mapa de calor «Por día» ──────────────────────────────────────────────────

/**
 * Estado de un día para la vista «Por día»: la regla es la de estadoDia. En hábitos semanales y
 * mensuales un día sin hacer no es un fallo («sin actividad»), y en los de máximo por semana o mes
 * lo que se marca es que hubo consumo. dia: hecho | parcial | no | sin | pausa.
 */
export function celdaDia(d, fecha, hoy) {
  const { habito, registros } = d
  const tipo = tipoDeHabito(habito)
  const diario = habito.frecuencia === 'DIARIA'
  if (fecha > hoy) return { dia: 'sin', textoDia: 'día futuro' }
  if (fecha < habito.fecha_inicio) return { dia: 'sin', textoDia: 'antes de empezar' }
  const estado = estadoDia({ ...d, hoy }, fecha)
  if (estado === 'pausa') return { dia: 'pausa', textoDia: 'en pausa' }
  const r = registros.get(fecha)
  const hubo = conActividad(r)
  const celda = (dia, textoDia) => ({
    dia, textoDia,
    cantidad: tipo === 'veces' ? null : [numero((tipo === 'limite' ? r?.valor_decimal : r?.valor_progreso) ?? 0), habito.unidad].filter(Boolean).join(' '),
  })
  if (tipo === 'limite') {
    if (estado === 'noCumplido') return celda('no', 'por encima del límite')
    if (diario) return celda('hecho', 'dentro del límite')
    return hubo ? celda('hecho', 'con consumo') : celda('sin', 'sin consumo')
  }
  if (estado === 'cumplido') return celda('hecho', 'hecho')
  if (estado === 'fuera') return celda('sin', 'no tocaba')
  if (diario && hubo) return celda('parcial', 'en parte')
  if (estado === 'pendiente') return celda('sin', 'pendiente')
  return estado === 'noCumplido' ? celda('no', 'no hecho') : celda('sin', 'sin actividad')
}

/** Leyenda de «Por día»: solo los estados que ese tipo de hábito puede tener. */
export function leyendaDias(habito) {
  const limite = tipoDeHabito(habito) === 'limite'
  const diario = habito.frecuencia === 'DIARIA'
  const enParte = diario && !limite && (tipoDeHabito(habito) === 'cantidad' || habito.veces_por_dia > 1)
  return [
    ['hecho', limite ? (diario ? 'Dentro del límite' : 'Con consumo') : 'Hecho'],
    enParte && ['parcial', 'En parte'],
    limite ? ['no', 'Por encima del límite'] : diario && ['no', 'No hecho'],
    ['sin', limite && !diario ? 'Sin consumo' : 'Sin actividad o no tocaba'],
    ['pausa', 'En pausa'],
  ].filter(Boolean)
}

/** «N de M días hechos», con los días cerrados que cuenta el %. Semanales y mensuales no se cuentan por días. */
export function recuentoDias(d, desde) {
  if (d.habito.frecuencia !== 'DIARIA') return null
  const periodos = periodosCerrados(d, desde)
  if (periodos.length === 0) return null
  const que = tipoDeHabito(d.habito) === 'limite' ? 'dentro del límite' : 'hechos'
  return `${periodos.filter((p) => p.cumplido).length} de ${periodos.length} días ${que} (sin contar hoy)`
}

export const textoCelda = { fuera: 'sin datos', pausa: 'en pausa', sin: 'sin actividad', curso: 'semana en curso', cumplida: 'semana cumplida', no: 'semana no cumplida' }

export function tendenciaDe(v, pausado, clave) {
  if (pausado) return { titulo: 'En pausa', texto: 'En pausa: no entra en la comparación.', puntos: null }
  if (v.puntos == null) return { titulo: 'Sin comparación', texto: `Falta uno de los dos tramos (${COMPARA[clave].frase}).`, puntos: null }
  const titulo = v.puntos >= UMBRAL ? 'Sube' : v.puntos <= -UMBRAL ? 'Baja' : 'Sin cambios'
  return { titulo, puntos: v.puntos, texto: `De ${tanto(v.anterior)} a ${tanto(v.actual)} (${COMPARA[clave].frase}).` }
}

export const etiquetaPeriodo = (unidad, c) => (unidad === 'mes' ? formatear(c, { month: 'long', year: 'numeric' }) : `Semana del ${corta(c)}`)
