// Une las sesiones de Health Connect con la bitácora de natación (docs/EJERCICIO_HEALTH_CONNECT.md, sección 15).
// Nada se recalcula: ritmo, SWOLF y técnica son los que anotó el reloj.
//
// TÉRMINOS: lo que la API llama «ciclo» (ciclos, ciclosPorLargo, mPorCiclo, cadencia*) es en pantalla una
// «brazada»: la brazada completa de ambos brazos. «Movimientos de brazo» cuenta cada brazo: el doble.

import { actividadDe, catalogo } from './deportes.js'

const porOrden = (a, b) => a.fecha.localeCompare(b.fecha) || (a.inicio ?? '').localeCompare(b.inicio ?? '') || (a.numero ?? 0) - (b.numero ?? 0)

/**
 * [hc]: sesiones de GET /sesiones. [bitacora]: las de GET /natacion (vacía si no responde).
 * Una natación de Health Connect y una de la bitácora del mismo día son la misma, por orden.
 */
export function unir(hc, bitacora = []) {
  const { deportes, clave } = catalogo([...hc.map(actividadDe), 'Natación'])
  const porDia = new Map()
  for (const b of [...bitacora].sort(porOrden)) porDia.set(b.fecha, [...(porDia.get(b.fecha) ?? []), b])

  const sesiones = [...hc].sort(porOrden).map((s) => {
    const sp = clave(actividadDe(s))
    const b = sp === 'nat' ? porDia.get(s.fecha)?.shift() ?? null : null
    return {
      fecha: s.fecha, inicio: s.inicio, sp, deReloj: true,
      // El tiempo que enseña Zepp: sin pausas ni descansos. [totalSeg] es de inicio a fin
      durSeg: s.activoSeg ?? s.duracionSeg ?? b?.tiempoSeg ?? null,
      activoSeg: s.activoSeg ?? null,
      totalSeg: s.duracionSeg ?? null,
      distM: s.distanciaM ?? b?.distanciaM ?? null,
      kcal: s.kcalActivas ?? b?.kcal ?? null,
      fc: s.fcMedia ?? b?.pulsoMedio ?? null,
      tramos: s.segmentos ?? [],
      bit: b,
    }
  })
  for (const b of [...porDia.values()].flat()) {
    sesiones.push({
      fecha: b.fecha, inicio: null, sp: 'nat', deReloj: false,
      durSeg: b.tiempoSeg ?? null, distM: b.distanciaM ?? null, kcal: b.kcal ?? null, fc: b.pulsoMedio ?? null,
      tramos: [], bit: b,
    })
  }
  // [id] solo identifica dentro de la memoria de la pantalla; no va a la dirección
  sesiones.sort((a, b) => porOrden({ ...a, numero: a.bit?.numero }, { ...b, numero: b.bit?.numero }))
  sesiones.forEach((s, i) => { s.id = i })
  return { sesiones, deportes }
}
