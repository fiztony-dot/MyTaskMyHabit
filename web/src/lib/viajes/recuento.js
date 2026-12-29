// Las cuentas de países y ciudades: las usan MyTravels y el resumen de Inicio
import { PAISES_POR_CONT } from '../../data/paises'

// Recuento único de ciudades. Con el control en el año actual no se descarta ninguna,
// tampoco las guardadas con una fecha futura
export function ciudadesContadas(lugares, { anio = null, continente = null } = {}) {
  const set = continente ? PAISES_POR_CONT[continente] : null
  const sinTope = anio == null || anio >= new Date().getFullYear()
  return lugares.filter(l => (l.tipo ?? 'ciudad') === 'ciudad'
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
