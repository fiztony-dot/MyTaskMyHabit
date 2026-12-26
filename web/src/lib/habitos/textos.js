// Textos de la tarjeta, el calendario y el detalle. Puros, para poder probarlos.

import { formatear } from './fechas.js'

export const numero = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })

export const esPeriodico = (h) => h.frecuencia !== 'DIARIA' && h.tipo_objetivo !== 'LIMITE_MAXIMO'

const unidad = (h) => (h.unidad ? ` ${h.unidad}` : '')

const ETIQUETAS = {
  cumplido: 'Cumplido',
  noCumplido: 'No cumplido',
  sinRegistroCumplido: 'Cumplido sin registro',
  sinActividad: 'Sin actividad',
  pendiente: 'Pendiente hoy',
  pausa: 'En pausa',
  fuera: 'Fuera de periodo',
  enCurso: 'Hoy, en curso',
}

export function etiquetaEstado(habito, estado) {
  if (esPeriodico(habito)) {
    if (estado === 'cumplido') return 'Hecho'
    if (estado === 'pendiente') return 'Sin registro hoy'
  }
  return ETIQUETAS[estado]
}

export function leyendaDe(habito) {
  if (habito.tipo_objetivo === 'LIMITE_MAXIMO') return ['cumplido', 'noCumplido', 'sinRegistroCumplido', 'pausa', 'fuera']
  const sinHacer = esPeriodico(habito) ? 'sinActividad' : 'noCumplido'
  return ['cumplido', sinHacer, 'pendiente', 'pausa', 'fuera']
}

/** Texto corto del estado de hoy. [dato]: { habito, registros, hoy, hoyEstado } */
export function textoHoy({ habito, registros, hoy, hoyEstado }) {
  const r = registros.get(hoy)
  if (hoyEstado === 'pausa') return 'En pausa'
  if (hoyEstado === 'fuera') return 'Hoy no toca'
  if (habito.tipo_objetivo === 'LIMITE_MAXIMO') {
    if (hoyEstado === 'sinRegistroCumplido') return 'Cumplido sin registro'
    const valor = `${numero(r.valor_decimal)}${unidad(habito)}`
    return hoyEstado === 'cumplido' ? `Dentro del límite · ${valor}` : `Límite superado · ${valor}`
  }
  const parcial = hoyEstado === 'pendiente' && habito.es_compuesto_por_tareas && r?.valor_progreso > 0
  if (parcial) return 'Parcial hoy'
  if (!esPeriodico(habito)) return ETIQUETAS[hoyEstado]
  if (hoyEstado === 'cumplido') {
    return habito.tipo_objetivo === 'CUANTITATIVO' ? `Hecho hoy · ${numero(r.valor_progreso)}${unidad(habito)}` : 'Hecho hoy'
  }
  return 'Sin registro hoy'
}

/**
 * Segunda línea de la tarjeta, o null. Los diarios no la llevan (repetiría el estado),
 * salvo los de tareas, que muestran cuántas van hoy.
 */
export function lineaTarjeta(dato, totalTareas = 0) {
  const { habito, registros, hoy } = dato
  const tareas = habito.es_compuesto_por_tareas && totalTareas > 0
    ? `${numero(registros.get(hoy)?.valor_progreso ?? 0)} de ${totalTareas} tareas hoy` : null
  if (habito.frecuencia === 'DIARIA') return tareas
  return tareas ? `${textoProgreso(dato)} · ${tareas}` : textoProgreso(dato)
}

/** «mié, 23 dic · Hecho · 5 Minutos», para cada casilla de la mini-semana. */
export function textoDia({ habito, registros }, fecha, estado) {
  const r = registros.get(fecha)
  const valor = habito.tipo_objetivo === 'CUANTITATIVO' ? r?.valor_progreso
    : habito.tipo_objetivo === 'LIMITE_MAXIMO' ? r?.valor_decimal : null
  const partes = [formatear(fecha, { weekday: 'short', day: 'numeric', month: 'short' }), etiquetaEstado(habito, estado)]
  if (valor != null) partes.push(`${numero(valor)}${unidad(habito)}`)
  return partes.join(' · ')
}

/** «Objetivo semanal cumplido», o null. */
export function textoObjetivoCumplido({ habito, actual }) {
  if (!esPeriodico(habito) || !actual.cumplido) return null
  return `Objetivo ${habito.frecuencia === 'SEMANAL' ? 'semanal' : 'mensual'} cumplido`
}

/** «40/100 min esta semana», «3/5 esta semana», «10/19 días este mes». */
export function textoProgreso({ habito, actual }) {
  const cuando = { DIARIA: 'hoy', SEMANAL: 'esta semana', MENSUAL: 'este mes' }[habito.frecuencia]
  const cifras = `${numero(actual.progreso)}/${numero(actual.objetivo)}`
  if (habito.tipo_objetivo === 'LIMITE_MAXIMO') return `${cifras}${unidad(habito)} ${cuando} (máximo)`
  if (habito.tipo_objetivo === 'CUANTITATIVO') return `${cifras}${unidad(habito)} ${cuando}`
  return `${cifras}${habito.frecuencia === 'MENSUAL' ? ' días' : ''} ${cuando}`
}
