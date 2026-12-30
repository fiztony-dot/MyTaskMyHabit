// El mapa de Inicio: Europa en grande y el mundo en un recuadro abajo a la izquierda.
// Europa se encaja entera a la derecha del recuadro, así este no puede tapar ningún país europeo
import { geoMercator, geoNaturalEarth1 } from 'd3-geo'

export const ANCHO = 1000
export const ALTO = 430
export const RECUADRO = { x: 0, y: ALTO - 160, ancho: 300, alto: 160 }
// El norte de Escandinavia queda fuera para que los países se vean más grandes
export const EUROPA = { oeste: -12, este: 40, sur: 35.5, norte: 67 }

export function proyecciones(mundo) {
  const { oeste, este, sur, norte } = EUROPA
  const esquinas = { type: 'MultiPoint', coordinates: [[oeste, sur], [este, sur], [oeste, norte], [este, norte]] }
  const europa = geoMercator().fitExtent([[RECUADRO.x + RECUADRO.ancho + 12, 6], [ANCHO - 6, ALTO - 6]], esquinas).clipExtent([[0, 0], [ANCHO, ALTO]])
  const { x, y, ancho, alto } = RECUADRO
  return { europa, mundo: geoNaturalEarth1().fitExtent([[x + 6, y + 6], [x + ancho - 6, y + alto - 6]], mundo) }
}
