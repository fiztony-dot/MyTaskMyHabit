import * as C from './calc.js'

/** Los datos del móvil con lo que todavía va de camino puesto por encima. */
export function montar(crudo, correcciones) {
  if (!crudo) return { crudo, correcciones, datos: null }
  const datos = C.preparar(C.conCorrecciones(crudo, correcciones))
  datos.editable = true
  datos.pendientes = new Set(correcciones.filter((c) => c.estado === 'pendiente').map((c) => c.ficha))
  return { crudo, correcciones, datos }
}
