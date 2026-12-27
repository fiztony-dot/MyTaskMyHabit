import { unidadPeriodo, enTantoPorCiento } from '../../lib/habitos/calculo'
import { numero } from '../../lib/habitos/textos'

export { numero }
export const tanto = (fraccion) => `${enTantoPorCiento(fraccion)} %`
export const racha = (habito, n) => `${n} ${unidadPeriodo(habito.frecuencia, n)}`

export function textoObjetivo(v) {
  const cada = { DIARIA: 'al día', SEMANAL: 'a la semana', MENSUAL: 'al mes' }[v.frecuencia]
  if (v.tipo_objetivo === 'LIMITE_MAXIMO') return `Máximo ${numero(v.limite_maximo ?? 0)} ${v.unidad ?? ''} ${cada}`
  if (v.tipo_objetivo === 'CUANTITATIVO') return `${numero(v.objetivo_valor ?? v.veces_por_dia)} ${v.unidad ?? ''} ${cada}`
  if (v.objetivo_porcentaje_dias != null && v.frecuencia !== 'DIARIA') return `${v.objetivo_porcentaje_dias} % de los días, ${cada}`
  return `${v.veces_por_dia} ${v.veces_por_dia === 1 ? 'vez' : 'veces'} ${cada}`
}

// Lo que se lee en el hueco de un mes sin barra
export const marcaDe = (m) => ({ alta: 'sin datos aún', pausa: 'pausa' })[m.hueco] ?? null
