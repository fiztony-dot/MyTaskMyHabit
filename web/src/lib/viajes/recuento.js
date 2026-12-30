// Las cuentas de países y ciudades: las usan MyTravels y el resumen de Inicio
import { PAISES_POR_CONT } from '../../data/paises'

const hoyLocal = () => new Date().toLocaleDateString('sv-SE')

/** MyTravels es solo de lugares visitados: futuro es una fecha posterior a hoy o, sin día, un año posterior. */
export const esFuturo = (l, hoy = hoyLocal()) => (l.fecha_visita
  ? l.fecha_visita.slice(0, 10) > hoy
  : l.anio != null && l.anio > Number(hoy.slice(0, 4)))

/** Lo que se dice al intentar guardar una fecha futura; null si se puede guardar. */
export const avisoFuturo = (fechas, hoy) => (esFuturo(fechas, hoy)
  ? 'Aquí solo van lugares visitados: la fecha no puede ser futura.'
  : null)

// Recuento único de ciudades, sin las de fecha futura
export function ciudadesContadas(lugares, { anio = null, continente = null } = {}) {
  const set = continente ? PAISES_POR_CONT[continente] : null
  const sinTope = anio == null || anio >= new Date().getFullYear()
  return lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad'
    && !esFuturo(l)
    && (!set || set.has(l.pais_codigo))
    && (sinTope || l.anio == null || l.anio <= anio))
}

export function agruparPorPais(lugares) {
  const grupos = {}
  for (const l of lugares) {
    const g = grupos[l.pais_codigo] ??= { alpha2: l.pais_codigo, nombre: l.pais_nombre, ciudades: [], lugPais: null }
    if ((l.tipo ?? 'ciudad') === 'ciudad') g.ciudades.push(l)
    else g.lugPais = l
  }
  return Object.values(grupos).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Los lugares ya visitados hasta [anio], nunca más allá del año en curso. Sin año también cuentan. */
export function visitados(lugares, anio = new Date().getFullYear()) {
  const tope = Math.min(anio, new Date().getFullYear())
  return lugares.filter(l => !esFuturo(l) && (l.anio == null || l.anio <= tope))
}

/** La cifra de países y ciudades de la cabecera, las tarjetas y el resumen de Inicio. */
export function recuento(lugares, anio) {
  const hechos = visitados(lugares, anio)
  return { paises: agruparPorPais(hechos).length, ciudades: ciudadesContadas(hechos).length }
}
