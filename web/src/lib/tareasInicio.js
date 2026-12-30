// MyTasks en Inicio: atrasadas, hoy y mañana; nada posterior
import { sortPrioFecha } from '../hooks/useFiltros.js'

const dia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fechaDe = (t) => t.fecha_limite.substring(0, 10)
const porFechaYHora = (a, b) => fechaDe(a).localeCompare(fechaDe(b))
  || (a.hora_limite ?? '99').localeCompare(b.hora_limite ?? '99') || sortPrioFecha(a, b)

/** Los grupos con tareas, en orden. Las mismas que cuenta el módulo: sin completadas ni bandeja. */
export function agrupar(tareas, ahora = new Date()) {
  const hoy = dia(ahora)
  const manana = dia(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1))
  const abiertas = tareas.filter((t) => t.fecha_limite && !t.esta_completada && !t.pendiente_clasificar)
  return [
    ['atrasadas', 'Atrasadas', (f) => f < hoy],
    ['hoy', 'Hoy', (f) => f === hoy],
    ['manana', 'Mañana', (f) => f === manana],
  ].map(([clave, titulo, entra]) => ({ clave, titulo, tareas: abiertas.filter((t) => entra(fechaDe(t))).sort(porFechaYHora) }))
    .filter((g) => g.tareas.length)
}

/** Cuántas filas enteras caben, dado dónde acaba cada una; si sobra alguna, se reserva sitio para «y N más». */
export function cuantasCaben(finales, alto, altoMas) {
  if (finales.every((f) => f <= alto)) return finales.length
  return finales.filter((f) => f <= alto - altoMas).length
}
