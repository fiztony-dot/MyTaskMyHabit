import { unidadPeriodo, enTantoPorCiento } from '../../lib/habitos/calculo'

export const ESTADOS = {
  cumplido: 'Cumplido',
  noCumplido: 'No cumplido',
  sinRegistroCumplido: 'Cumplido sin registro',
  pendiente: 'Pendiente hoy',
  pausa: 'En pausa',
  fuera: 'Fuera de periodo',
}

export const numero = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })
export const tanto = (fraccion) => `${enTantoPorCiento(fraccion)} %`
export const racha = (habito, n) => `${n} ${unidadPeriodo(habito.frecuencia, n)}`

const ESTE = { DIARIA: 'hoy', SEMANAL: 'esta semana', MENSUAL: 'este mes' }

export function textoPeriodo({ habito, actual }) {
  const unidad = habito.tipo_objetivo === 'FRECUENCIA'
    ? (habito.frecuencia === 'DIARIA' ? '' : ' días')
    : ` ${habito.unidad ?? ''}`
  const enlace = habito.tipo_objetivo === 'LIMITE_MAXIMO' ? 'de un máximo de' : 'de'
  return `${numero(actual.progreso)} ${enlace} ${numero(actual.objetivo)}${unidad} ${ESTE[habito.frecuencia]}`
}

export function textoObjetivo(v) {
  const cada = { DIARIA: 'al día', SEMANAL: 'a la semana', MENSUAL: 'al mes' }[v.frecuencia]
  if (v.tipo_objetivo === 'LIMITE_MAXIMO') return `Máximo ${numero(v.limite_maximo ?? 0)} ${v.unidad ?? ''} ${cada}`
  if (v.tipo_objetivo === 'CUANTITATIVO') return `${numero(v.objetivo_valor ?? v.veces_por_dia)} ${v.unidad ?? ''} ${cada}`
  if (v.objetivo_porcentaje_dias != null && v.frecuencia !== 'DIARIA') return `${v.objetivo_porcentaje_dias} % de los días, ${cada}`
  return `${v.veces_por_dia} ${v.veces_por_dia === 1 ? 'vez' : 'veces'} ${cada}`
}
