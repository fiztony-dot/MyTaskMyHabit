// Textos de las cifras. Un valor ausente se escribe «—», nunca 0.

import { formatear } from '../habitos/fechas.js'
import { numero } from '../habitos/textos.js'

export const SIN = '—'
export { numero }

/** «45 min», «1 h 05 min». */
export function duracion(seg) {
  if (seg == null) return SIN
  const min = Math.round(seg / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
}

export function distancia(m) {
  if (m == null) return SIN
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km`
}

/** «2:05», minutos y segundos. */
export function reloj(seg) {
  if (seg == null) return SIN
  const s = Math.round(seg)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const calorias = (n) => (n == null ? SIN : `${numero(Math.round(n))} kcal`)
export const pulso = (n) => (n == null ? SIN : `${Math.round(n)} ppm`)
export const sesiones = (n) => `${numero(n)} ${n === 1 ? 'sesión' : 'sesiones'}`
export const conSigno = (n, texto = numero) => (n > 0 ? `+${texto(n)}` : n < 0 ? `−${texto(-n)}` : texto(0))

export const diaCorto = (f) => formatear(f, { day: 'numeric', month: 'short' })
export const diaLargo = (f) => formatear(f, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
export const nombrePeriodo = (tipo, inicio) => (tipo === 'mes'
  ? formatear(inicio, { month: 'long', year: 'numeric' })
  : `Semana del ${formatear(inicio)}`)
