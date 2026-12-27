import { actividadesPorUso } from '../../lib/ejercicio/calculo'

const HUECOS = 7
export const OTRAS = 'Otras'

/**
 * El color sigue a la actividad: se reparte sobre todos los datos, no sobre el rango, así que no
 * cambia al filtrar. A partir de la octava actividad se juntan en «Otras».
 */
export function coloresDe(sesiones) {
  const orden = actividadesPorUso(sesiones)
  const colores = new Map(orden.slice(0, HUECOS).map((a, i) => [a, `var(--hb-cat-${i + 1})`]))
  return {
    series: [...colores.keys(), ...(orden.length > HUECOS ? [OTRAS] : [])],
    serie: (actividad) => (colores.has(actividad) ? actividad : OTRAS),
    color: (actividad) => colores.get(actividad) ?? 'var(--section-resto)',
  }
}
