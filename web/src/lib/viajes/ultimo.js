// El último lugar visitado que se añadió: primero las ciudades; si no hay ninguna, el país
import { visitados } from './recuento.js'

const antiguedad = (l) => `${l.creado_en ?? l.created_at ?? ''}|${String(l.id ?? '').padStart(12, '0')}`

export function ultimoAnadido(lugares) {
  const hechos = visitados(lugares)
  const ciudades = hechos.filter((l) => (l.tipo ?? 'ciudad') === 'ciudad')
  return [...(ciudades.length ? ciudades : hechos)].sort((a, b) => antiguedad(b).localeCompare(antiguedad(a)))[0] ?? null
}
