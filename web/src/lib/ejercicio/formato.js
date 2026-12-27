// Textos en castellano. Un valor ausente se escribe «—», nunca 0.

export const SIN = '—'
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

const partes = (f) => {
  const [a, m, d] = f.split('-').map(Number)
  return { dia: d, mes: m - 1, semana: new Date(Date.UTC(a, m - 1, d)).getUTCDay() }
}
export const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1)
export const nombreDia = (f) => DIAS[partes(f).semana]
/** «sáb 26 dic» */
export const diaBreve = (f) => { const p = partes(f); return `${DIAS[p.semana].slice(0, 3)} ${p.dia} ${MESES_CORTOS[p.mes]}` }
/** «sábado 26 de diciembre» */
export const diaLargo = (f) => { const p = partes(f); return `${DIAS[p.semana]} ${p.dia} de ${MESES[p.mes]}` }
/** «26 dic» */
export const diaCorto = (f) => { const p = partes(f); return `${p.dia} ${MESES_CORTOS[p.mes]}` }

export const decimal = (v, n) => v.toFixed(n).replace('.', ',')

/** «45 min», «1 h 05 min». */
export function duracion(seg) {
  if (seg == null) return SIN
  const min = Math.round(seg / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
}

/** «2:05» */
export function reloj(seg) {
  if (seg == null) return SIN
  const s = Math.round(seg)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const ritmo = (seg) => (seg == null ? SIN : `${reloj(seg)} /100 m`)
/** «1,2 km» o «850 m». */
export const km = (m) => (m == null ? SIN : m >= 1000 ? `${decimal(m / 1000, 1)} km` : `${Math.round(m)} m`)
/** En natación, la distancia de una sesión va en metros. */
export const distanciaSesion = (s) => (s.distM > 0 ? (s.sp === 'nat' ? `${Math.round(s.distM)} m` : km(s.distM)) : SIN)
